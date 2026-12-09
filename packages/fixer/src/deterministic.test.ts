import { readFileSync } from 'node:fs';
import {
  cp,
  readFile,
  writeFile,
  mkdir,
  mkdtemp,
  realpath,
  symlink,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
  behaviourHarness,
  commandEnvironment,
  decideVerification,
  runCommand,
  scanSnapshot,
} from '@pravah/verifier';
import { applyDeterministic, UnsupportedPattern } from './deterministic.js';
import { fixEngine, fixCheckSchema } from './config.js';
import { removeScratch } from './worktree.js';

const demo = fileURLToPath(new URL('../../../demo/chaicart/', import.meta.url));
const files = {
  'PV-01': [
    'app/actions.ts',
    'pravah-redaction.ts',
    'pravah-redaction.test.mjs',
  ],
  'PV-02': ['app/api/account/erase/route.ts', 'pravah-erase.test.mjs'],
  'PV-03': ['app/api/account/export/route.ts', 'pravah-export.test.mjs'],
  'PV-04': [
    'app/actions.ts',
    'app/api/account/export/route.ts',
    'app/signup/page.tsx',
    'prisma/schema.prisma',
    'prisma/migrations/20261205000100_pravah_consent/migration.sql',
    'pravah-consent.test.mjs',
    'pravah-export.test.mjs',
  ],
};

async function fixture(run: (root: string) => Promise<void>) {
  const parent = await realpath(tmpdir());
  const prefix = 'pravah-transform-test-';
  const root = await mkdtemp(join(parent, prefix));
  try {
    for (const name of [
      'app',
      'lib',
      'prisma',
      'tsconfig.json',
      'package.json',
      'run-tests.mjs',
    ]) {
      await cp(join(demo, name), join(root, name), {
        recursive: true,
        filter: (path) => !/\.db(?:-journal)?$/.test(path),
      });
    }
    await run(root);
  } finally {
    await removeScratch(root, parent, prefix);
  }
}

const snapshot = (root: string) =>
  scanSnapshot(root, Date.now() + 30_000, runCommand);
const read = (root: string, name: string) =>
  readFile(join(root, name), 'utf8').then((value) =>
    value.replaceAll('\r\n', '\n'),
  );

it('applies the four ChaiCart transforms, matches golden output and produces no second patch', async () => {
  await fixture(async (root) => {
    for (const check of fixCheckSchema.options) {
      const before = await snapshot(root);
      expect(await applyDeterministic(root, check, before.findings)).toBe(true);
      const output = Object.fromEntries(
        await Promise.all(
          files[check].map(async (file) => [file, await read(root, file)]),
        ),
      );
      expect(output).toMatchSnapshot(check);
      const after = await snapshot(root);
      const succeeded = { code: 0, stdout: '' };
      const verified = decideVerification(
        check,
        before,
        after,
        succeeded,
        succeeded,
      );
      expect(verified.verified, verified.reason).toBe(true);
      expect(after.checks.find(({ id }) => id === check)?.status).toBe(
        'closed',
      );
      expect(await applyDeterministic(root, check, after.findings)).toBe(false);
      for (const file of files[check])
        expect(await read(root, file)).toBe(output[file]);
    }
    const resolvePackage = createRequire(import.meta.url).resolve;
    const modules = join(root, 'node_modules');
    await mkdir(modules);
    for (const name of ['typescript', 'zod']) {
      await symlink(
        dirname(resolvePackage(name + '/package.json')),
        join(modules, name),
        process.platform === 'win32' ? 'junction' : 'dir',
      );
    }
    const suite = await runCommand({
      program: process.execPath,
      args: ['run-tests.mjs'],
      cwd: root,
      env: commandEnvironment(),
      timeoutMs: 30_000,
      capture: true,
    });
    expect(suite.code, suite.stdout).toBe(0);
    expect(suite.stdout).toMatch(/pass\s+4\b/);
  });
}, 120_000);

it('refuses an unexpected session implementation before writing a route', async () => {
  await fixture(async (root) => {
    const findings = (await snapshot(root)).findings;
    await writeFile(
      join(root, 'lib/session.ts'),
      'export async function getUser() { return null; }',
    );
    await expect(
      applyDeterministic(root, 'PV-02', findings),
    ).rejects.toBeInstanceOf(UnsupportedPattern);
    await expect(
      read(root, 'app/api/account/erase/route.ts'),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });
}, 45_000);

it('never selects AI without both explicit settings', () => {
  expect(fixEngine({ OPENAI_API_KEY: 'fictional' })).toBe('deterministic');
  expect(fixEngine({ PRAVAH_FIX_ENGINE: 'ai' })).toBe('deterministic');
  expect(
    fixEngine({ PRAVAH_FIX_ENGINE: 'ai', PRAVAH_FIX_PROVIDER: 'none' }),
  ).toBe('deterministic');
  expect(fixEngine({ PRAVAH_FIX_PROVIDER: 'openai' })).toBe('deterministic');
  expect(
    fixEngine({ PRAVAH_FIX_ENGINE: 'ai', PRAVAH_FIX_PROVIDER: 'openai' }),
  ).toBe('ai');
});

it('refuses account templates when ownership or export credentials need review', async () => {
  await fixture(async (root) => {
    const before = await snapshot(root);
    const path = 'prisma/schema.prisma';
    const schema = await read(root, path);
    await writeFile(
      join(root, path),
      schema.replace(
        'fields: [addressId], references: [id]',
        'fields: [addressId], references: [id], onDelete: Cascade',
      ),
    );
    await expect(
      applyDeterministic(root, 'PV-02', before.findings),
    ).rejects.toThrow('a relation can change rows outside the account');
    await expect(
      read(root, 'app/api/account/erase/route.ts'),
    ).rejects.toMatchObject({ code: 'ENOENT' });

    await writeFile(
      join(root, path),
      schema.replace(
        '  postalCode String',
        '  postalCode String\n  api_key String?',
      ),
    );
    await expect(
      applyDeterministic(root, 'PV-03', before.findings),
    ).rejects.toThrow('related model may contain authentication material');
    await expect(
      read(root, 'app/api/account/export/route.ts'),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });
}, 45_000);

it('refuses consent when failed signup validation is not guarded', async () => {
  await fixture(async (root) => {
    const before = await snapshot(root);
    const path = 'app/actions.ts';
    const modified = (await read(root, path)).replace(
      "if (!result.success) redirect('/signup?error=invalid');",
      '',
    );
    await writeFile(join(root, path), modified);
    await expect(
      applyDeterministic(root, 'PV-04', before.findings),
    ).rejects.toThrow('expected guarded signup validation');
    expect(await read(root, path)).toBe(modified);
    await expect(read(root, 'pravah-consent.test.mjs')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });
}, 45_000);

it('refuses a dynamic logging payload and leaves every file untouched', async () => {
  await fixture(async (root) => {
    const before = await snapshot(root);
    const path = 'app/actions.ts';
    const modified = (await read(root, path)).replace(
      '{ orderId: order.id, phone: user.phone, address }',
      '{ ...address, phone: user.phone }',
    );
    await writeFile(join(root, path), modified);
    await expect(
      applyDeterministic(root, 'PV-01', before.findings),
    ).rejects.toThrow('Unsupported pattern: dynamic log object');
    expect(await read(root, path)).toBe(modified);
    await expect(read(root, 'pravah-redaction.ts')).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });
}, 45_000);

it('wires account routes into an existing Express Router with the matched cookie helper', async () => {
  await fixture(async (root) => {
    await writeFile(
      join(root, 'lib/session.ts'),
      `
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { prisma } from './db';
const sessionCookie = 'session';
function hashSession(token: string) { return createHash('sha256').update(token).digest('hex'); }
export async function getUser(req: Request) {
  const token = req.cookies?.[sessionCookie];
  if (typeof token !== 'string' || !token) return null;
  return prisma.user.findUnique({ where: { sessionHash: hashSession(token) }, select: { id: true }, });
}
`,
    );
    await writeFile(
      join(root, 'router.ts'),
      `
import { Router } from 'express';
export const router = Router();
router.get('/health', (_req, res) => res.json({ status: 'ok' }));
`,
    );
    for (const check of ['PV-02', 'PV-03'] as const) {
      const before = await snapshot(root);
      expect(await applyDeterministic(root, check, before.findings)).toBe(true);
      expect(
        (await snapshot(root)).checks.find(({ id }) => id === check)?.status,
      ).toBe('closed');
    }
  });
}, 45_000);

it('passes independent behaviour tests for the ChaiCart erase, export and consent patches and rejects tampered ones', async () => {
  await fixture(async (root) => {
    const resolvePackage = createRequire(import.meta.url).resolve;
    const modules = join(root, 'node_modules');
    await mkdir(modules);
    for (const name of ['typescript', 'zod']) {
      await symlink(
        dirname(resolvePackage(name + '/package.json')),
        join(modules, name),
        process.platform === 'win32' ? 'junction' : 'dir',
      );
    }
    const behaviour = (check: 'PV-02' | 'PV-03' | 'PV-04', file: string) =>
      behaviourHarness(
        { check, cwd: root, file, schema: 'prisma/schema.prisma' },
        { fs: { readFileSync }, path: { join }, createRequire },
      );
    const erase = 'app/api/account/erase/route.ts';
    const exporter = 'app/api/account/export/route.ts';
    for (const check of ['PV-02', 'PV-03', 'PV-04'] as const) {
      const before = await snapshot(root);
      expect(await applyDeterministic(root, check, before.findings)).toBe(true);
      const file = check === 'PV-02' ? erase : check === 'PV-03' ? exporter : 'app/actions.ts';
      const result = await behaviour(check, file);
      expect(result.passed, result.reason).toBe(true);
    }

    const original = await read(root, erase);
    await writeFile(join(root, erase), original.replaceAll('{ userId: sessionUser.id }', '{}'));
    expect(await behaviour('PV-02', erase)).toMatchObject({ passed: false });
    await writeFile(join(root, erase), original.replace(/\s*await tx\.address\.deleteMany\([^\n]*\n/, '\n'));
    expect(await behaviour('PV-02', erase)).toMatchObject({ passed: false });
    await writeFile(join(root, erase), original);

    const exported = await read(root, exporter);
    await writeFile(join(root, exporter), exported.replace("findMany({ where: { userId: sessionUser.id } })", 'findMany()'));
    expect(await behaviour('PV-03', exporter)).toMatchObject({
      passed: false, reason: 'The export included another user\u2019s data.',
    });
    await writeFile(join(root, exporter), exported.replace('if (!sessionUser) { return new Response(null, { status: 401 }); }', ''));
    expect(await behaviour('PV-03', exporter)).toMatchObject({ passed: false });

    const actions = await read(root, 'app/actions.ts');
    await writeFile(join(root, 'app/actions.ts'), actions.replace(/\s*consent: \{ create: [^\n]*\n/, '\n'));
    expect(await behaviour('PV-04', 'app/actions.ts')).toMatchObject({
      passed: false, reason: 'Signup did not record exactly one consent for the new account.',
    });
  });
}, 120_000);
