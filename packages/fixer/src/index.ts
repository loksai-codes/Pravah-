import {
  appendFile,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  writeFile,
} from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import {
  explainCommand,
  isBehaviourCheck,
  managerFor,
  prepareDependencies,
  readManifest,
  runBehaviourTests,
  runCommand,
  sandboxCommand,
  scanSnapshot,
  stageContainerTools,
  verifyFix,
  type BehaviourResult,
  type RunCommand,
  type Sandbox,
  type Snapshot,
} from '@pravah/verifier';
import { runAgent } from './agent.js';
import {
  fixBranch,
  fixCheckSchema,
  fixConfig,
  fixEngine,
  type FixEngine,
  type FixCheck,
} from './config.js';
import { buildPrompt } from './prompt.js';
import { applyDeterministic } from './deterministic.js';
import {
  assertTip,
  git,
  inspectBaseline,
  removeScratch,
  removeWorktree,
  repository,
  stageCandidate,
  type GitContext,
} from './worktree.js';

export interface FixOptions {
  check: FixCheck;
  logPath?: string;
  env?: NodeJS.ProcessEnv;
  run?: RunCommand;
  /** Trusted scanner and package-manager payload for the hosted deterministic runner. */
  hostedVerifierPath?: string;
  onPhase?: (phase: string) => void;
}

const manifestWithTests = z.looseObject({
  scripts: z.record(z.string(), z.string()).optional(),
});
export interface FixAttempt {
  check: FixCheck;
  branch: string | null;
  model: string | null;
  engine: FixEngine;
  effort: 'medium' | 'high' | null;
  durationMs: number;
  verified: boolean;
  reason: string;
  tokens: number | null;
  commit: string | null;
  /**
   * Pravah-owned behaviour tests for erasure, export and consent fixes. Null
   * for checks that do not need them. A failure keeps the candidate but means
   * the pull request must be a draft that needs human review.
   */
  behaviour: BehaviourResult | null;
}
export interface FixResult extends FixAttempt {
  logPath: string;
  before?: Snapshot['readiness'];
  after?: Snapshot['readiness'];
}

export async function fixRepo(
  repoPath: string,
  options: FixOptions,
): Promise<FixResult> {
  const check = fixCheckSchema.parse(options.check);
  const env = options.env ?? process.env;
  const run = options.run ?? runCommand;
  const phase = options.onPhase;
  phase?.('setup');
  const logPath = resolve(
    options.logPath ??
      env.PRAVAH_FIX_LOG ??
      join(homedir(), '.pravah', 'fix-attempts.jsonl'),
  );
  await mkdir(dirname(logPath), { mode: 0o700, recursive: true });
  const initialLog = await open(logPath, 'a', 0o600);
  await initialLog.close();

  const started = Date.now();
  const attempt: FixAttempt = {
    check,
    branch: null,
    model: null,
    engine: 'deterministic',
    effort: null,
    durationMs: 0,
    verified: false,
    reason: 'The attempt did not finish.',
    tokens: null,
    commit: null,
    behaviour: null,
  };
  let before: Snapshot | undefined;
  let after: Snapshot | undefined;
  let parent: string | undefined;
  let scratch: string | undefined;
  let target: string | undefined;
  let candidate: string | undefined;
  let repo: string | undefined;
  let targetCreated = false;
  let branchCreated = false;
  let candidateCreated = false;
  let expectedTip: string | undefined;
  const ownedTips = new Set<string>();
  let hooks: string | undefined;
  const prefix = 'pravah-fix-';

  try {
    attempt.engine = fixEngine(env);
    const config = attempt.engine === 'ai' ? fixConfig(check, env) : undefined;
    const containerTools = config ? undefined : options.hostedVerifierPath;
    if (containerTools === '')
      throw new Error('The hosted verifier payload is missing.');
    attempt.model = config?.model ?? null;
    attempt.effort = config?.effort ?? null;
    const deadline = started + (config?.timeoutMs ?? 420_000);
    phase?.('worktree setup');
    const { cwd, sha } = await repository(repoPath, { run, deadline });
    repo = cwd;
    const branch = fixBranch(check, sha);
    attempt.branch = branch;
    parent = await realpath(tmpdir());
    scratch = await mkdtemp(join(parent, prefix));
    target = join(scratch, 'target');
    candidate = join(scratch, 'candidate');
    hooks = join(scratch, 'hooks');
    const codexHome = join(scratch, 'sandbox-home');
    const excludes = join(scratch, 'excludes');
    await mkdir(hooks);
    await mkdir(codexHome);
    await writeFile(
      excludes,
      '/.cache/pravah-tmp/\nnode_modules/\n.next/\n',
      'utf8',
    );
    const gitContext: GitContext = { run, deadline, hooks, excludes };
    await git(repo, ['worktree', 'add', '-b', branch, target, sha], gitContext);
    targetCreated = true;
    branchCreated = true;
    expectedTip = sha;
    ownedTips.add(sha);
    await inspectBaseline(target, gitContext);

    phase?.('baseline scan');
    before = await scanSnapshot(target, deadline, run);
    if (before.diagnosticCount)
      throw new Error('Baseline scanner diagnostics prevent verification.');
    if (!before.findings.some((finding) => finding.checkId === check)) {
      throw new Error(check + ' is absent from the baseline.');
    }
    const manifest = await readManifest(target);
    const files = await readdir(target);
    const manager = managerFor(manifest, files);
    await mkdir(join(target, '.cache', 'pravah-tmp'), { recursive: true });
    const sandbox: Sandbox = {
      cwd: target,
      deadline,
      run,
      codexHome,
      prismaEnginesDir: env.PRAVAH_PRISMA_ENGINES_DIR,
      container: containerTools !== undefined,
    };
    if (!sandbox.container) {
      phase?.('sandbox probe');
      const probe = await sandboxCommand(sandbox, process.execPath, [
        '--version',
      ]);
      if (probe.code !== 0 || probe.stopped)
        throw new Error(explainCommand('The offline Codex sandbox', probe));
    }
    if (config) {
      phase?.('dependency preparation');
      const install = await prepareDependencies(
        sandbox,
        manifest,
        manager,
        files,
      );
      if (install.code !== 0 || install.stopped)
        throw new Error(explainCommand('Offline dependency install', install));

      phase?.('patch generation');
      const agent = await runAgent(
        target,
        await buildPrompt(check, before.findings),
        config,
        deadline,
        run,
        env,
      );
      attempt.tokens = agent.tokens;
      if (agent.reason) throw new Error(agent.reason);
    } else {
      phase?.('patch generation');
      await applyDeterministic(target, check, before.findings);
      if (sandbox.container && !manifest.scripts.test?.trim()) {
        const packagePath = join(target, 'package.json');
        const text = await readFile(packagePath, 'utf8');
        const raw = manifestWithTests.parse(JSON.parse(text));
        raw.scripts = { ...raw.scripts, test: 'node --test ./*.test.mjs' };
        await writeFile(packagePath, JSON.stringify(raw, null, 2) + '\n');
      }
    }
    phase?.('candidate commit');
    await assertTip(target, branch, sha, gitContext);
    await stageCandidate(target, gitContext);

    const patched = await readManifest(target);
    for (const script of ['typecheck', 'test'] as const) {
      if (
        manifest.scripts[script]?.trim() &&
        manifest.scripts[script] !== patched.scripts[script]
      ) {
        throw new Error(
          'The patch changes the existing ' + script + ' command.',
        );
      }
    }
    if (managerFor(patched, await readdir(target)) !== manager) {
      throw new Error('The patch changes the package manager.');
    }
    const tree = (await git(target, ['write-tree'], gitContext)).trim();
    const newTip = (
      await git(
        target,
        [
          '-c',
          'user.name=Pravah',
          '-c',
          'user.email=pravah@localhost',
          'commit-tree',
          tree,
          '-p',
          sha,
          '--no-gpg-sign',
          '-m',
          'fix(privacy): address ' + check,
        ],
        gitContext,
      )
    ).trim();
    ownedTips.add(newTip);
    await git(
      target,
      ['update-ref', 'refs/heads/' + branch, newTip, sha],
      gitContext,
    );
    expectedTip = newTip;
    // Verification starts from the committed tree, with no agent-created ignored files or dependencies.
    phase?.('verification worktree setup');
    await removeWorktree(repo, scratch, target, gitContext);
    targetCreated = false;
    await git(repo, ['worktree', 'add', target, branch], gitContext);
    targetCreated = true;
    await mkdir(join(target, '.cache', 'pravah-tmp'), { recursive: true });
    if (containerTools) await stageContainerTools(target, containerTools);
    phase?.('dependency preparation');
    const reinstall = await prepareDependencies(
      sandbox,
      patched,
      manager,
      await readdir(target),
    );
    if (reinstall.code !== 0 || reinstall.stopped)
      throw new Error(explainCommand('Offline dependency install', reinstall));
    if (
      (await git(target, ['diff', 'HEAD', '--name-only', '-z'], gitContext))
        .length
    ) {
      throw new Error('Dependency preparation changed tracked files.');
    }
    phase?.('re-scan worktree setup');
    await git(
      repo,
      ['worktree', 'add', '--detach', candidate, expectedTip],
      gitContext,
    );
    candidateCreated = true;
    if (containerTools) {
      await mkdir(join(candidate, '.cache', 'pravah-tmp'), { recursive: true });
      await stageContainerTools(candidate, containerTools);
    }

    phase?.('verification preflight');
    const verification = await verifyFix({
      check,
      before,
      sandbox,
      manifest: patched,
      manager,
      scanCwd: candidate,
      onPhase: phase,
    });
    after = verification.after;
    if (verification.verified && isBehaviourCheck(check)) {
      phase?.('behaviour tests');
      const file = await behaviourTarget(target, check, before);
      attempt.behaviour = file
        ? await runBehaviourTests(sandbox, {
            check,
            file,
            schema: 'prisma/schema.prisma',
          })
        : {
            passed: false,
            reason:
              'No supported handler was found for the independent behaviour tests.',
          };
    }
    if (verification.verified) phase?.('candidate integrity check');
    await assertTip(target, branch, expectedTip, gitContext);
    if (
      (await git(target, ['diff', 'HEAD', '--name-only', '-z'], gitContext))
        .length
    ) {
      throw new Error('Verification commands changed tracked files.');
    }
    attempt.verified = verification.verified;
    attempt.reason = verification.reason;
    if (attempt.verified) attempt.commit = expectedTip;
  } catch (error) {
    // Reasons constructed by the runner are safe. Unknown filesystem/schema/tool errors stay generic.
    const message = error instanceof Error ? error.message : '';
    attempt.reason = safeReason(message);
  } finally {
    const cleanup: GitContext = { run, deadline: Date.now() + 120_000, hooks };
    let cleanupFailed = false;
    try {
      if (repo && scratch && candidate && candidateCreated) {
        await removeWorktree(repo, scratch, candidate, cleanup);
        candidateCreated = false;
      }
    } catch {
      cleanupFailed = true;
    }
    try {
      if (repo && scratch && target && targetCreated) {
        await removeWorktree(repo, scratch, target, cleanup);
        targetCreated = false;
      }
      if (
        repo &&
        attempt.branch &&
        branchCreated &&
        !attempt.verified &&
        !targetCreated
      ) {
        const ref = 'refs/heads/' + attempt.branch;
        const tip = (
          await git(
            repo,
            ['for-each-ref', '--format=%(objectname)', ref],
            cleanup,
          )
        ).trim();
        if (tip && ownedTips.has(tip)) {
          await git(repo, ['update-ref', '-d', ref, tip], cleanup);
        } else if (tip) {
          cleanupFailed = true;
        }
      }
      if (scratch && parent && !candidateCreated && !targetCreated) {
        await removeScratch(scratch, parent, prefix);
      }
    } catch {
      cleanupFailed = true;
    }
    if (cleanupFailed) {
      attempt.reason +=
        ' Cleanup did not finish; inspect the runner-owned worktree and branch.';
    }
    attempt.durationMs = Date.now() - started;
    await appendFile(logPath, JSON.stringify(attempt) + '\n', {
      encoding: 'utf8',
      mode: 0o600,
    });
  }
  return {
    ...attempt,
    logPath,
    before: before?.readiness,
    after: after?.readiness,
  };
}

async function exists(path: string) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

// The handler is located from the scanned finding and the supported layouts,
// not from the patch, so the behaviour tests stay independent of it.
async function behaviourTarget(
  root: string,
  check: 'PV-02' | 'PV-03' | 'PV-04',
  before: Snapshot,
) {
  const candidates =
    check === 'PV-04'
      ? before.findings
          .filter(({ checkId }) => checkId === check)
          .flatMap(({ evidence }) => evidence.map(({ file }) => file))
      : [
          'app/api/account/' + (check === 'PV-02' ? 'erase' : 'export') + '/route.ts',
          'lib/pravah-' + (check === 'PV-02' ? 'erase' : 'export') + '.ts',
        ];
  for (const file of new Set(candidates)) {
    if (/^[\w./[\]-]+\.tsx?$/.test(file) && !file.includes('..') && (await exists(join(root, file))))
      return file;
  }
}

function safeReason(message: string) {
  const first = message.split('\n')[0];
  if (first.startsWith('Unsupported pattern: ')) return first.slice(0, 300);
  return /^(?:Set PRAVAH_FIX_MODEL|Fix time and token|The target|Pass the root|Git (?:rev-parse|config|worktree|ls-files|diff|add|symbolic-ref|update-ref|write-tree|-c) |Invalid base commit|A tracked |A repository file|Repository inspection |The worktree |The patch |Potential credentials|Baseline scanner|PV-0[1-4] is absent|Pravah check |The offline Codex sandbox |The hosted verifier |A lockfile is required|Unsupported package manager|Offline dependency install |Codex |Dependency preparation |Verification commands )/.test(
    first,
  )
    ? first.slice(0, 300)
    : 'The fix attempt failed while preparing, running or verifying the candidate.';
}

export { fixCheckSchema, fixEngine, type FixCheck } from './config.js';
