import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { stdout } from 'node:process';
import { URL } from 'node:url';

// Fetch the binaries for the locked Prisma release without running install hooks.
const fixtureRequire = createRequire(
  new URL('../../demo/chaicart/package.json', import.meta.url),
);
const prisma = fixtureRequire.resolve('prisma/package.json');
const engineManifest = createRequire(prisma).resolve(
  '@prisma/engines/package.json',
);
const engineRequire = createRequire(engineManifest);
const { enginesVersion } = engineRequire('@prisma/engines-version');
const { BinaryType, download } = engineRequire('@prisma/fetch-engine');
const directory = dirname(engineManifest);

await download({
  version: enginesVersion,
  binaries: {
    [BinaryType.SchemaEngineBinary]: directory,
    [BinaryType.QueryEngineLibrary]: directory,
  },
  binaryTargets: ['debian-openssl-3.0.x'],
});
stdout.write(directory + '\n');
