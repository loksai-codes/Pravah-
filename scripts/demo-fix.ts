import { copyFile, lstat, mkdir, mkdtemp, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixRepo, fixCheckSchema } from '../packages/fixer/dist/index.js';
import { git, removeScratch } from '../packages/fixer/dist/worktree.js';
import {
  runCommand,
  scanSnapshot,
  type Snapshot,
} from '../packages/verifier/dist/index.js';

function score(readiness: Snapshot['readiness']) {
  return readiness.score === null
    ? 'no applicable checks'
    : `${(readiness.score * 100).toFixed(1)}% (${readiness.closed}/${readiness.applicable})`;
}

async function main() {
  const demo = fileURLToPath(new URL('../demo/chaicart/', import.meta.url));
  const demoRequire = createRequire(join(demo, 'package.json'));
  const prismaEnginesDir =
    process.env.PRAVAH_PRISMA_ENGINES_DIR ??
    dirname(
      demoRequire.resolve('@prisma/engines/package.json', {
        paths: [dirname(demoRequire.resolve('prisma/package.json'))],
      }),
    );
  const parent = await realpath(tmpdir());
  const prefix = 'pravah-demo-';
  const scratch = await mkdtemp(join(parent, prefix));
  const context = () => ({
    run: runCommand,
    deadline: Date.now() + 60_000,
    hooks: join(scratch, 'hooks'),
  });
  const target = join(scratch, 'chaicart');
  let failures = 0;
  try {
    await mkdir(context().hooks);
    await mkdir(target);
    const files = (
      await git(
        demo,
        [
          'ls-files',
          '--cached',
          '--others',
          '--exclude-standard',
          '-z',
          '--',
          '.',
        ],
        context(),
      )
    )
      .split('\0')
      .filter(Boolean);
    if (!files.includes('package.json'))
      throw new Error('ChaiCart tracked files were not found.');
    for (const name of files) {
      const source = resolve(demo, name);
      const file = resolve(target, name);
      if (
        relative(demo, source).startsWith('..') ||
        relative(target, file).startsWith('..') ||
        !(await lstat(source)).isFile()
      )
        throw new Error('ChaiCart contains an unexpected tracked path.');
      await mkdir(dirname(file), { recursive: true });
      await copyFile(source, file);
    }
    await git(target, ['init', '--initial-branch=demo'], context());
    await git(target, ['add', '--all'], context());
    await git(
      target,
      [
        '-c',
        'user.name=Pravah Demo',
        '-c',
        'user.email=demo@localhost',
        'commit',
        '--no-gpg-sign',
        '-m',
        'chore: prepare fresh ChaiCart demo',
      ],
      context(),
    );
    const before = await scanSnapshot(target, Date.now() + 60_000, runCommand);
    console.log('Before: ' + score(before.readiness));
    for (const check of fixCheckSchema.options) {
      const attempt = await fixRepo(target, {
        check,
        env: {
          ...process.env,
          PRAVAH_FIX_ENGINE: 'deterministic',
          PRAVAH_PRISMA_ENGINES_DIR: prismaEnginesDir,
        },
        logPath: join(scratch, 'fix-attempts.jsonl'),
      });
      console.log(check + ': ' + attempt.reason);
      if (attempt.verified && attempt.branch)
        await git(target, ['switch', attempt.branch], context());
      else failures += 1;
    }
    const after = await scanSnapshot(target, Date.now() + 60_000, runCommand);
    console.log('After: ' + score(after.readiness));
  } finally {
    await removeScratch(scratch, parent, prefix);
  }
  if (failures) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof Error ? error.message : 'The demo fix run did not finish.',
  );
  process.exitCode = 1;
}
