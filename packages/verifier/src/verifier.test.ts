import { describe, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import {
  decideVerification,
  verifyFix,
  runCommand,
  commandEnvironment,
  type CheckId,
  type CommandResult,
  type Snapshot,
} from './index.js';
import { packageScript, sandboxArgs } from './sandbox.js';

const ids: CheckId[] = [
  'PV-01',
  'PV-02',
  'PV-03',
  'PV-04',
  'PV-05',
  'PV-06',
  'PV-07',
  'PV-08',
];
const commandOk: CommandResult = { code: 0, stdout: '' };
function state(...open: CheckId[]): Snapshot {
  return {
    checks: ids.map((id) => ({
      id,
      status: open.includes(id) ? 'open' : 'closed',
    })),
    findings: open.map((checkId) => ({
      checkId,
      evidence: [{ file: 'src/source.ts', line: 1, snippet: checkId }],
    })),
    diagnosticCount: 0,
    readiness: {
      closed: 8 - open.length,
      applicable: 8,
      score: (8 - open.length) / 8,
    },
  };
}

describe('verification decision', () => {
  it('requires passing commands, an explicit closure and no new findings', () => {
    const before = state('PV-01', 'PV-07');
    const after = state('PV-07');
    expect(
      decideVerification('PV-01', before, after, commandOk, commandOk).verified,
    ).toBe(true);
    expect(
      decideVerification(
        'PV-01',
        before,
        after,
        { code: 1, stdout: '' },
        commandOk,
      ).reason,
    ).toMatch(/Typecheck/);
    expect(
      decideVerification('PV-01', before, after, commandOk, {
        code: null,
        stdout: '',
        stopped: 'timeout',
      }).reason,
    ).toMatch(/time budget/);
    expect(
      decideVerification('PV-01', before, before, commandOk, commandOk).reason,
    ).toMatch(/did not close/);
    expect(
      decideVerification(
        'PV-01',
        before,
        state('PV-07', 'PV-08'),
        commandOk,
        commandOk,
      ).reason,
    ).toMatch(/New findings: PV-08/);
    expect(
      decideVerification(
        'PV-01',
        before,
        { ...after, diagnosticCount: 1 },
        commandOk,
        commandOk,
      ).reason,
    ).toMatch(/diagnostics/);
  });

  it('ignores moved lines and rejects an additional occurrence under the same check', () => {
    const before = state('PV-01', 'PV-07');
    const after = state('PV-07');
    after.findings[0].evidence[0].line = 80;
    expect(
      decideVerification('PV-01', before, after, commandOk, commandOk).verified,
    ).toBe(true);
    after.findings[0].evidence.push({
      ...after.findings[0].evidence[0],
      line: 90,
    });
    expect(
      decideVerification('PV-01', before, after, commandOk, commandOk).reason,
    ).toMatch(/additional evidence/);
  });

  it('does not treat a check becoming inapplicable as closure', () => {
    const after = state();
    after.checks[0].status = 'not_applicable';
    expect(
      decideVerification('PV-01', state('PV-01'), after, commandOk, commandOk)
        .verified,
    ).toBe(false);
  });

  it('skips the test and scan when typecheck fails, with no unsandboxed script fallback', async () => {
    const run = vi.fn().mockResolvedValue({ code: 2, stdout: '' });
    const result = await verifyFix({
      check: 'PV-01',
      before: state('PV-01'),
      manifest: {
        scripts: { typecheck: 'tsc', test: 'node --test' },
        dependencies: {},
        devDependencies: {},
        optionalDependencies: {},
      },
      manager: 'npm',
      sandbox: {
        cwd: '/repo',
        codexHome: '/isolated',
        deadline: Date.now() + 60_000,
        run,
      },
    });
    expect(result.reason).toMatch(/Typecheck/);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toMatchObject({
      program: 'codex',
      args: expect.arrayContaining([
        'sandbox',
        ':workspace',
        'sandbox_workspace_write.network_access=false',
      ]),
    });
    expect(run.mock.calls[0][0].env.GITHUB_TOKEN).toBeUndefined();
  });

  it('selects explicit offline workspace permission profiles', () => {
    expect(sandboxArgs('/work', 'node', ['--version'], 'linux')).toEqual(
      expect.arrayContaining([
        'sandbox',
        'linux',
        '-P',
        ':workspace',
        'sandbox_workspace_write.network_access=false',
      ]),
    );
    expect(
      sandboxArgs('C:/work', 'node', ['--version'], 'win32').slice(0, 2),
    ).toEqual(['sandbox', '-P']);
  });

  it('runs pnpm with mutable state and staged Prisma engines inside the worktree', async () => {
    const run = vi.fn().mockResolvedValue(commandOk);
    const cwd = '/work';
    await packageScript(
      {
        cwd,
        codexHome: '/isolated',
        deadline: Date.now() + 60_000,
        prismaEnginesDir: '/trusted/prisma',
        run,
      },
      'pnpm',
      'test',
    );
    const cache = join(cwd, '.cache', 'pravah-tmp');
    expect(run.mock.calls[0][0]).toMatchObject({
      args: expect.arrayContaining([
        'sandbox_workspace_write.network_access=false',
        'sandbox_workspace_write.writable_roots=[]',
        process.execPath,
        expect.stringMatching(/[\\/]bin[\\/]pnpm\.cjs$/),
      ]),
      env: {
        npm_config_offline: 'true',
        npm_config_store_dir: join(cache, 'pnpm-store'),
        npm_config_cache_dir: join(cache, 'pnpm-cache'),
        npm_config_state_dir: join(cache, 'pnpm-state'),
        PRISMA_SCHEMA_ENGINE_BINARY: join(
          cache,
          'prisma-engines',
          process.platform === 'win32' ? 'schema-engine.exe' : 'schema-engine',
        ),
        PRISMA_QUERY_ENGINE_LIBRARY: join(
          cache,
          'prisma-engines',
          'query-engine.node',
        ),
      },
    });
  });

  it('terminates a running command at the wall-clock limit', async () => {
    const result = await runCommand({
      program: process.execPath,
      args: ['-e', 'setInterval(() => {}, 10_000)'],
      cwd: process.cwd(),
      env: commandEnvironment(),
      timeoutMs: 120,
    });
    expect(result.stopped).toBe('timeout');
  });

  it('captures a bounded stdout and stderr tail only on a failed diagnostic run', async () => {
    const command = {
      program: process.execPath,
      args: [
        '-e',
        'process.stdout.write("prefix" + "x".repeat(9000) + "failure-tail"); process.exitCode = 9',
      ],
      cwd: process.cwd(),
      env: commandEnvironment(),
      timeoutMs: 10_000,
    };
    const failed = await runCommand({ ...command, captureTail: true });
    expect(failed.code).toBe(9);
    expect(failed.stdout).toBe('');
    expect(failed.outputTail).toContain('failure-tail');
    expect(failed.outputTail).not.toContain('prefix');
    expect(failed.outputTail?.length).toBeLessThanOrEqual(8192);
    const stderr = await runCommand({
      ...command,
      args: ['-e', 'process.stderr.write("error-tail"); process.exitCode = 9'],
      captureTail: true,
    });
    expect(stderr.outputTail).toBe('error-tail');
    expect((await runCommand(command)).outputTail).toBeUndefined();
  });
});
