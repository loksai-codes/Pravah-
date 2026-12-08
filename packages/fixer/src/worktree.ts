import { lstat, readFile, realpath, rm } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  commandEnvironment,
  explainCommand,
  type RunCommand,
} from '@pravah/verifier';

const maxFileBytes = 4 * 1024 * 1024;
const protectedPath =
  /(?:^|\/)(?:\.git|\.codex|node_modules|\.next|\.turbo)(?:\/|$)|^\.github\/workflows\/|(?:^|\/)\.env(?:\.|$)|\.(?:pem|key|p12|pfx)$/i;
const credentials =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{16,})\b|(?:api[_-]?key|access[_-]?token|secret[_-]?key|client[_-]?secret|auth[_-]?token)[\s"']*[:=]\s*["'][A-Za-z0-9_./+-]{24,}["']/i;
const testFile =
  /(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i;

export interface GitContext {
  run: RunCommand;
  deadline: number;
  hooks?: string;
  excludes?: string;
}

export async function git(
  cwd: string,
  args: readonly string[],
  context: GitContext,
  allowMissing = false,
) {
  const env = {
    ...commandEnvironment(),
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
  };
  const flags = ['-c', 'core.fsmonitor=false', '-c', 'core.quotePath=false'];
  if (context.hooks) flags.push('-c', 'core.hooksPath=' + context.hooks);
  if (context.excludes)
    flags.push('-c', 'core.excludesFile=' + context.excludes);
  const result = await context.run({
    program: 'git',
    args: [...flags, ...args],
    cwd,
    env,
    timeoutMs: context.deadline - Date.now(),
    capture: true,
  });
  if (
    result.stopped ||
    (result.code !== 0 && !(allowMissing && result.code === 1))
  ) {
    throw new Error(explainCommand('Git ' + args[0], result));
  }
  return result.stdout;
}

export async function repository(repoPath: string, context: GitContext) {
  let cwd: string;
  try {
    cwd = await realpath(repoPath);
  } catch {
    throw new Error('The target repository directory is unavailable.');
  }
  if (!(await lstat(cwd)).isDirectory())
    throw new Error('The target must be a repository directory.');
  const root = (
    await git(cwd, ['rev-parse', '--show-toplevel'], context)
  ).trim();
  if ((await realpath(root)) !== cwd)
    throw new Error('Pass the root of the target Git repository.');
  const filters = await git(
    cwd,
    ['config', '--local', '--name-only', '--get-regexp', '^filter\\.'],
    context,
    true,
  );
  if (filters.trim())
    throw new Error('The target repository has a local Git checkout filter.');
  const sha = (
    await git(cwd, ['rev-parse', '--verify', 'HEAD^{commit}'], context)
  ).trim();
  return { cwd, sha };
}

const records = (text: string) => text.split('\0').filter(Boolean);

function inside(root: string, path: string) {
  const name = relative(root, path);
  return (
    name !== '' &&
    name !== '..' &&
    !name.startsWith('..' + sep) &&
    !isAbsolute(name)
  );
}

async function inspectFile(root: string, name: string, allowMissing: boolean) {
  const path = resolve(root, name);
  if (!inside(root, path))
    throw new Error('The patch contains a path outside the worktree.');
  const stat = await lstat(path).catch((error: unknown) => {
    if (
      allowMissing &&
      error instanceof Error &&
      'code' in error &&
      error.code === 'ENOENT'
    )
      return null;
    throw new Error('A repository file could not be inspected.');
  });
  if (!stat) return;
  if (!stat.isFile() || !inside(root, await realpath(path))) {
    throw new Error(
      'A repository file is not a regular file within the worktree.',
    );
  }
  if (stat.size > maxFileBytes)
    throw new Error('A repository file exceeds the inspection limit.');
  const content = (await readFile(path)).toString('utf8');
  if (credentials.test(content))
    throw new Error('Potential credentials detected in repository content.');
}

export async function inspectBaseline(cwd: string, context: GitContext) {
  const tracked = records(
    await git(cwd, ['ls-files', '--stage', '-z'], context),
  );
  for (const record of tracked) {
    if (Date.now() >= context.deadline)
      throw new Error('Repository inspection exceeded the time budget.');
    const tab = record.indexOf('\t');
    const mode = record.slice(0, 6);
    const file = record.slice(tab + 1);
    if (tab < 0 || !['100644', '100755'].includes(mode)) {
      throw new Error(
        'A tracked symbolic link or submodule requires separate review.',
      );
    }
    if (
      /^\.codex(?:\/|$)/i.test(file) ||
      (protectedPath.test(file) &&
        !/\.env\.(?:example|sample|template)$/i.test(file) &&
        /\.env|\.(?:pem|key|p12|pfx)$/i.test(file))
    ) {
      throw new Error(
        'The worktree contains a tracked credential file or project Codex configuration.',
      );
    }
    await inspectFile(cwd, file, false);
  }
}

export async function stageCandidate(cwd: string, context: GitContext) {
  const unstaged = records(
    await git(
      cwd,
      [
        'ls-files',
        '--modified',
        '--deleted',
        '--others',
        '--exclude-standard',
        '-z',
      ],
      context,
    ),
  );
  const staged = records(
    await git(
      cwd,
      ['diff', '--cached', '--no-renames', '--name-only', '-z'],
      context,
    ),
  );
  const changed = [...new Set([...unstaged, ...staged])];
  if (!changed.length) throw new Error('The patch is empty.');
  if (changed.some((file) => protectedPath.test(file)))
    throw new Error('The patch changes a protected file.');
  for (const file of changed) {
    if (Date.now() >= context.deadline)
      throw new Error('Repository inspection exceeded the time budget.');
    await inspectFile(cwd, file, true);
  }

  await git(cwd, ['add', '--all'], context);
  const testChanges = records(
    await git(
      cwd,
      ['diff', '--cached', '--diff-filter=AM', '--name-only', '-z'],
      context,
    ),
  );
  if (!testChanges.some((file) => testFile.test(file)))
    throw new Error('The patch contains no added or updated tests.');
  const removed = records(
    await git(
      cwd,
      [
        'diff',
        '--cached',
        '--no-renames',
        '--diff-filter=D',
        '--name-only',
        '-z',
      ],
      context,
    ),
  );
  if (removed.some((file) => testFile.test(file)))
    throw new Error('The patch removes an existing test.');
  await git(cwd, ['diff', '--cached', '--check'], context);
}

export async function assertTip(
  cwd: string,
  branch: string,
  sha: string,
  context: GitContext,
) {
  const actual = (await git(cwd, ['rev-parse', 'HEAD'], context)).trim();
  const ref = (await git(cwd, ['symbolic-ref', 'HEAD'], context)).trim();
  if (actual !== sha || ref !== 'refs/heads/' + branch) {
    throw new Error(
      'The worktree branch or commit changed outside the fix runner.',
    );
  }
}

export async function removeScratch(
  root: string,
  parent: string,
  prefix: string,
) {
  const absolute = resolve(root);
  const stat = await lstat(absolute);
  if (
    resolve(absolute, '..') !== resolve(parent) ||
    !relative(parent, absolute).startsWith(prefix) ||
    !stat.isDirectory() ||
    stat.isSymbolicLink() ||
    (await realpath(absolute)) !== absolute
  ) {
    throw new Error('Unable to verify the temporary directory for cleanup.');
  }
  await rm(absolute, { recursive: true, force: true });
}

export async function removeWorktree(
  repo: string,
  scratch: string,
  path: string,
  context: GitContext,
) {
  if (
    ![join(scratch, 'target'), join(scratch, 'candidate')].includes(path) ||
    !inside(scratch, path) ||
    (await realpath(path)) !== path
  ) {
    throw new Error('Unable to verify the temporary worktree for cleanup.');
  }
  // Node can remove pnpm's Windows directory junctions and long paths before
  // Git clears the registration for this specific worktree.
  await rm(path, { recursive: true, force: true, maxRetries: 3 });
  await git(repo, ['worktree', 'remove', '--force', path], context);
}
