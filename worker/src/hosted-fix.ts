import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { fixRepo, type FixCheck } from '@pravah/fixer';
import type { fixFailureCode } from '@pravah/api';
import type { z } from 'zod';
import {
  runCommand,
  type Command,
  type CommandResult,
  type RunCommand,
} from '@pravah/verifier';
import { git } from './index.js';

export class HostedFixFailure extends Error {
  constructor(message: string, readonly code?: z.infer<typeof fixFailureCode>) {
    super(message);
  }
}

// Only selected tool diagnostics are emitted. Test names, source excerpts,
// stack traces and arbitrary output from repository scripts stay private.
export function diagnosticTail(
  output: string,
  secrets: readonly string[],
): string[] {
  for (const secret of secrets.filter(Boolean)) {
    for (const form of [
      secret,
      encodeURIComponent(secret),
      Buffer.from(secret).toString('base64'),
      Buffer.from('x-access-token:' + secret).toString('base64'),
    ]) {
      output = output.replaceAll(form, '[redacted]');
    }
  }
  return stripVTControlCharacters(output)
    .replace(
      /\b(?:gh[pousr]_[\w-]+|github_pat_[\w-]+|sk-(?:proj-)?[\w-]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16})\b/g,
      '[redacted]',
    )
    .split(/\r?\n/)
    .flatMap((line) => {
      const pnpm = /^\s*(ERR_PNPM_[A-Z0-9_]+)\b/.exec(line);
      if (pnpm) {
        const tarball =
          /https:\/\/registry\.npmjs\.org\/(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+\/-\/([a-z0-9_.-]+\.tgz)(?:[.\s]|$)/i.exec(
            line,
          );
        return [pnpm[1] + (tarball ? ' (' + tarball[1] + ')' : '')];
      }
      const ts = /\berror (TS\d{4,5}):/.exec(line);
      if (ts) return ['TypeScript error ' + ts[1]];
      const prisma = /^\s*Error:\s*(P\d{4})\b/.exec(line);
      if (prisma) return ['Prisma error ' + prisma[1]];
      const failure =
        /^\s*(not ok \d+|Error: Could not find Prisma Schema|Error: Failed to fetch (?:sha256 checksum|the engine file)|Docker: Error response from daemon|docker: Error response from daemon|fatal: not a git repository)\b/.exec(
          line,
        );
      return failure ? [failure[1]] : [];
    })
    .slice(-5);
}

function describeCommand(command: Command): string {
  const args = command.args;
  if (command.program === 'docker') {
    if (args.includes('install'))
      return 'docker run (pnpm install --offline --frozen-lockfile --ignore-scripts)';
    if (args.includes('typecheck')) return 'docker run (pnpm run typecheck)';
    if (args.includes('test')) return 'docker run (pnpm run test)';
    return 'docker run (Node re-scan)';
  }
  if (command.program === 'git') {
    const operation = args.find((arg) =>
      /^(?:rev-parse|worktree|ls-files|diff|add|config|write-tree|commit-tree|update-ref|for-each-ref|symbolic-ref)$/.test(
        arg,
      ),
    );
    return operation ? 'git ' + operation : 'git';
  }
  if (command.program === 'codex')
    return args[0] === 'exec' ? 'codex exec' : 'codex sandbox';
  return 'node (baseline scan)';
}

export async function verifyHostedFix(
  path: string,
  target: { commit: string; checkId: FixCheck },
  secrets: readonly string[] = [],
  run: RunCommand = runCommand,
) {
  const commitSha = await git(path, ['rev-parse', 'HEAD']);
  if (commitSha !== target.commit)
    throw new HostedFixFailure(
      'Fix failed during checkout validation. ChaiCart advanced since the scan. Run a fresh scan.',
      'stale-base',
    );
  await git(path, ['remote', 'remove', 'origin']);

  let phase = 'setup';
  let failed: { command: Command; result: CommandResult } | undefined;
  const result = await fixRepo(path, {
    check: target.checkId,
    logPath: join(path, '.git', 'pravah-attempt.jsonl'),
    hostedVerifierPath: process.env.PRAVAH_HOSTED_VERIFIER_PATH ?? '',
    env: {
      ...process.env,
      PRAVAH_FIX_TIMEOUT_MS: '420000',
      PRAVAH_FIX_TOKEN_BUDGET: '120000',
    },
    onPhase(next) {
      phase = next;
      failed = undefined;
    },
    async run(command) {
      const outcome = await run({ ...command, captureTail: true });
      // The first error in a phase is the primary failure, even if cleanup also fails.
      // A missing optional Git config value is represented by exit 1.
      if (
        (outcome.code !== 0 || outcome.stopped) &&
        !(
          outcome.code === 1 &&
          command.program === 'git' &&
          command.args.includes('--get-regexp')
        )
      ) {
        failed ??= { command, result: outcome };
      }
      return outcome;
    },
  });
  if (!result.verified || !result.branch || !result.commit) {
    const unsupported = result.reason.startsWith('Unsupported pattern:');
    const reason = unsupported
      ? 'The deterministic patch did not match the supported repository shape.'
      : result.reason;
    const details = failed
      ? [
          'Command: ' +
            describeCommand(failed.command) +
            ' (exit ' +
            (failed.result.code ?? 'unavailable') +
            ').',
          ...diagnosticTail(failed.result.outputTail ?? '', secrets).map(
            (line) => 'Output: ' + line,
          ),
        ]
      : [];
    throw new HostedFixFailure(
      ['Fix failed during ' + phase + '. ' + reason, ...details].join('\n'),
      unsupported ? 'unsupported-pattern' : undefined,
    );
  }
  return { ...result, branch: result.branch, commit: result.commit };
}
