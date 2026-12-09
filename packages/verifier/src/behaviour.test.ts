import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { behaviourScript, isBehaviourCheck } from './behaviour.js';
import { commandEnvironment, runCommand } from './command.js';

const schema = `model User {
  id     String  @id
  email  String
  notes  Note[]
}

model Note {
  id     String @id
  userId String
  user   User   @relation(fields: [userId], references: [id])
}
`;
const route = (where: string) => `import { prisma } from '../lib/db';
import { getUser } from '../lib/session';
export async function DELETE(request: Request) {
  const sessionUser = await getUser();
  if (!sessionUser) return new Response(null, { status: 401 });
  await prisma.$transaction(async (tx) => {
    await tx.note.deleteMany({ where: ${where} });
    await tx.user.deleteMany({ where: { id: sessionUser.id } });
  });
  return new Response(null, { status: 204 });
}
`;

async function runScript(source: string) {
  const root = await mkdtemp(join(tmpdir(), 'pravah-behaviour-'));
  try {
    await mkdir(join(root, 'prisma'));
    await mkdir(join(root, 'app'));
    await mkdir(join(root, 'node_modules'));
    await writeFile(join(root, 'package.json'), '{}');
    await writeFile(join(root, 'prisma', 'schema.prisma'), schema);
    await writeFile(join(root, 'app', 'route.ts'), source);
    await symlink(
      dirname(createRequire(import.meta.url).resolve('typescript/package.json')),
      join(root, 'node_modules', 'typescript'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    const script = join(root, 'behaviour.mjs');
    await writeFile(
      script,
      behaviourScript({ check: 'PV-02', cwd: root, file: 'app/route.ts', schema: 'prisma/schema.prisma' }),
    );
    const result = await runCommand({
      program: process.execPath, args: [script], cwd: root,
      env: commandEnvironment(), timeoutMs: 30_000, capture: true,
    });
    expect(result.code).toBe(0);
    return JSON.parse(result.stdout) as { passed: boolean; reason: string };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it('runs as a standalone script and passes an erase scoped to the signed-in user', async () => {
  expect(await runScript(route('{ userId: sessionUser.id }'))).toMatchObject({ passed: true });
}, 30_000);

it('fails an erase that deletes another user’s records or leaves dependents behind', async () => {
  expect(await runScript(route('{}'))).toEqual({
    passed: false, reason: 'Erasure changed another user’s records.',
  });
  // Deleting the user while a dependent row remains violates the foreign key, so the transaction rolls back.
  expect(await runScript(route("{ userId: 'nobody' }"))).toEqual({
    passed: false, reason: 'The handler threw during the behaviour tests.',
  });
}, 30_000);

it('limits behaviour tests to erasure, export and consent', () => {
  expect(['PV-01', 'PV-02', 'PV-03', 'PV-04', 'PV-05'].filter(isBehaviourCheck))
    .toEqual(['PV-02', 'PV-03', 'PV-04']);
});
