import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  commandEnvironment,
  type CommandResult,
  type RunCommand,
} from './command.js';
import { containerTools } from './container.js';
import { join } from 'node:path';
import {
  packageScript,
  sandboxCommand,
  type Manifest,
  type Sandbox,
} from './sandbox.js';

const id = z.enum([
  'PV-01',
  'PV-02',
  'PV-03',
  'PV-04',
  'PV-05',
  'PV-06',
  'PV-07',
  'PV-08',
]);
const snapshotSchema = z.object({
  checks: z
    .array(
      z.object({
        id,
        status: z.enum(['open', 'closed', 'not_applicable']),
      }),
    )
    .length(8)
    .refine((checks) => new Set(checks.map((check) => check.id)).size === 8),
  findings: z.array(
    z.object({
      checkId: id,
      evidence: z.array(
        z.object({
          file: z.string(),
          line: z.number().int().positive(),
          snippet: z.string(),
        }),
      ),
    }),
  ),
  diagnosticCount: z.number().int().nonnegative(),
  readiness: z.object({
    closed: z.number().int().nonnegative(),
    applicable: z.number().int().nonnegative(),
    score: z.number().min(0).max(1).nullable(),
  }),
});

export type Snapshot = z.infer<typeof snapshotSchema>;
export type CheckId = z.infer<typeof id>;
export interface Verification {
  verified: boolean;
  reason: string;
  after?: Snapshot;
}

export function explainCommand(stage: string, result: CommandResult) {
  if (result.stopped === 'timeout') return stage + ' exceeded the time budget.';
  if (result.stopped === 'interrupted') return stage + ' was interrupted.';
  if (result.stopped === 'spawn_failed') return stage + ' could not start.';
  if (result.stopped === 'output_limit')
    return stage + ' exceeded the output limit.';
  return stage + ' failed (exit ' + (result.code ?? 'unknown') + ').';
}

export async function scanSnapshot(
  cwd: string,
  deadline: number,
  run: RunCommand,
  sandbox?: Sandbox,
): Promise<Snapshot> {
  const scan = sandbox?.container
    ? await sandboxCommand(
        sandbox,
        'node',
        [join(containerTools(cwd), 'dist', 'scan-entry.js'), cwd],
        {},
        true,
      )
    : await run({
        program: process.execPath,
        args: [fileURLToPath(new URL('./scan-entry.js', import.meta.url)), cwd],
        cwd,
        env: commandEnvironment(),
        timeoutMs: deadline - Date.now(),
        capture: true,
      });
  if (scan.code !== 0 || scan.stopped)
    throw new Error(explainCommand('Pravah check', scan));
  try {
    return snapshotSchema.parse(JSON.parse(scan.stdout));
  } catch {
    throw new Error('Pravah check returned invalid verification data.');
  }
}

function occurrences(snapshot: Snapshot) {
  const counts = new Map<string, number>();
  for (const finding of snapshot.findings) {
    for (const item of finding.evidence) {
      const key = JSON.stringify([finding.checkId, item.file, item.snippet]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

export function decideVerification(
  check: CheckId,
  before: Snapshot,
  after: Snapshot,
  typecheck: CommandResult,
  test: CommandResult,
): Verification {
  const failed = (reason: string): Verification => ({
    verified: false,
    reason,
    after,
  });
  if (typecheck.code !== 0 || typecheck.stopped)
    return failed(explainCommand('Typecheck', typecheck));
  if (test.code !== 0 || test.stopped)
    return failed(explainCommand('Tests', test));
  if (before.diagnosticCount || after.diagnosticCount)
    return failed('Scanner diagnostics prevent verification.');
  if (!before.findings.some((finding) => finding.checkId === check))
    return failed(check + ' was absent from the baseline.');
  if (
    after.checks.find((entry) => entry.id === check)?.status !== 'closed' ||
    after.findings.some((finding) => finding.checkId === check)
  ) {
    return failed(check + ' did not close on re-scan.');
  }
  const priorIds = new Set(before.findings.map((finding) => finding.checkId));
  const newIds = after.findings
    .map((finding) => finding.checkId)
    .filter((id) => !priorIds.has(id));
  if (newIds.length)
    return failed('New findings: ' + [...new Set(newIds)].join(', ') + '.');
  const prior = occurrences(before);
  for (const [signature, count] of occurrences(after)) {
    if (count > (prior.get(signature) ?? 0))
      return failed(
        'The re-scan found additional evidence for an existing finding.',
      );
  }
  return {
    verified: true,
    reason:
      'Typecheck and tests passed, the target finding closed, and no new findings were observed.',
    after,
  };
}

export async function verifyFix({
  check,
  before,
  sandbox,
  manifest,
  manager,
  scanCwd = sandbox.cwd,
  onPhase,
}: {
  check: CheckId;
  before: Snapshot;
  sandbox: Sandbox;
  manifest: Manifest;
  manager: 'pnpm' | 'npm' | 'yarn';
  scanCwd?: string;
  onPhase?: (phase: 'typecheck' | 'tests' | 're-scan') => void;
}): Promise<Verification> {
  for (const script of ['typecheck', 'test'] as const) {
    if (!manifest.scripts[script]?.trim())
      return {
        verified: false,
        reason: 'Missing package.json ' + script + ' script.',
      };
  }
  onPhase?.('typecheck');
  const typecheck = await packageScript(sandbox, manager, 'typecheck');
  if (typecheck.code !== 0 || typecheck.stopped)
    return { verified: false, reason: explainCommand('Typecheck', typecheck) };
  onPhase?.('tests');
  const test = await packageScript(sandbox, manager, 'test');
  if (test.code !== 0 || test.stopped)
    return { verified: false, reason: explainCommand('Tests', test) };
  onPhase?.('re-scan');
  const after = await scanSnapshot(scanCwd, sandbox.deadline, sandbox.run, {
    ...sandbox,
    cwd: scanCwd,
  });
  return decideVerification(check, before, after, typecheck, test);
}

export {
  commandEnvironment,
  runCommand,
  type Command,
  type CommandResult,
  type RunCommand,
} from './command.js';
export {
  networkOff,
  workspaceRoots,
  workspaceTemp,
  workspaceEnvironment,
  managerFor,
  prepareDependencies,
  readManifest,
  sandboxCommand,
  type Manifest,
  type Sandbox,
} from './sandbox.js';
export { hostedVerifierImage, stageContainerTools } from './container.js';
export {
  behaviourChecks,
  behaviourHarness,
  isBehaviourCheck,
  runBehaviourTests,
  type BehaviourCheck,
  type BehaviourConfig,
  type BehaviourRuntime,
  type BehaviourResult,
} from './behaviour.js';
