import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

const shadowUrl = process.env.PRAVAH_MIGRATION_SHADOW_URL;
if (!shadowUrl) {
  throw new Error('Set PRAVAH_MIGRATION_SHADOW_URL to a disposable PostgreSQL database.');
}

const prismaDir = fileURLToPath(new URL('./', import.meta.url));
const amplifyDir = fileURLToPath(new URL('../../../migrations/', import.meta.url));
const prismaCli = fileURLToPath(import.meta.resolve('prisma/build/index.js'));
const amplifyFiles = readdirSync(amplifyDir).filter((name) => name.endsWith('.sql')).sort();
if (amplifyFiles.length === 0 || amplifyFiles.some((name) => !/^\d{14}_.+\.sql$/.test(name))) {
  throw new Error('Expected Amplify SQL migrations named <14-digit UTC timestamp>_<description>.sql.');
}

const replayDir = mkdtempSync(join(tmpdir(), 'pravah-amplify-migrations-'));
try {
  const prismaMigrations = join(prismaDir, 'migrations');
  copyFileSync(join(prismaMigrations, 'migration_lock.toml'), join(replayDir, 'migration_lock.toml'));
  // Adapt Amplify's flat history for Prisma's migration replay engine.
  for (const file of amplifyFiles) {
    const migrationDir = join(replayDir, file.slice(0, -'.sql'.length));
    mkdirSync(migrationDir);
    copyFileSync(join(amplifyDir, file), join(migrationDir, 'migration.sql'));
  }

  for (const [label, directory] of [['Amplify', replayDir], ['Prisma', prismaMigrations]]) {
    console.log(`Checking ${label} migrations against schema.prisma`);
    const result = spawnSync(process.execPath, [
      prismaCli, 'migrate', 'diff',
      '--from-migrations', directory,
      '--to-schema-datamodel', join(prismaDir, 'schema.prisma'),
      '--shadow-database-url', shadowUrl,
      '--exit-code',
    ], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
    }
  }
} finally {
  rmSync(replayDir, { recursive: true, force: true });
}
