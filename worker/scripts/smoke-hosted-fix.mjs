import assert from 'node:assert/strict';
import process from 'node:process';
import { runCommand } from '@pravah/verifier';
import { verifyHostedFix } from '../dist/hosted-fix.js';
import { git, scanResultFor, withClone } from '../dist/index.js';

const fullName = process.env.PRAVAH_DEMO_REPO;
assert.ok(fullName && process.env.PRAVAH_HOSTED_VERIFIER_PATH);
process.env.PRAVAH_FIX_ENGINE = 'deterministic';
const verifierCanary = 'ci-verifier-secret-canary';
process.env.PRAVAH_WORKER_SECRET = verifierCanary;

const dockerCommands = [];
const result = await withClone(
  { fullName, defaultBranch: 'main' },
  undefined,
  async (path) => {
    const scan = await scanResultFor(path);
    const finding = scan.findings.find(({ checkId }) => checkId === 'PV-01');
    assert.ok(finding, 'Public ChaiCart must contain the PV-01 demo finding');
    const fix = await verifyHostedFix(
      path,
      { commit: scan.commitSha, checkId: finding.checkId },
      [verifierCanary],
      (command) => {
        assert.notEqual(command.program, 'codex');
        if (command.program === 'docker' && command.args[0] === 'run') {
          const network = command.args.indexOf('--network');
          assert.ok(network > 0);
          assert.equal(command.args[network + 1], 'none');
          assert.equal(
            command.args.filter((argument) => argument === '--mount').length,
            1,
          );
          assert.equal(
            command.args[command.args.indexOf('--user') + 1],
            process.getuid() + ':' + process.getgid(),
          );
          assert.notEqual(process.getuid(), 0);
          assert.ok(command.args.includes('--read-only'));
          assert.ok(
            command.args.includes('--cpus') &&
              command.args.includes('--memory'),
          );
          assert.ok(
            !command.args.some((argument) => argument.includes(verifierCanary)),
          );
          assert.equal(command.env.PRAVAH_WORKER_SECRET, undefined);
          dockerCommands.push(command.args);
        }
        return runCommand(command);
      },
    );
    const manifest = JSON.parse(
      await git(path, ['show', fix.commit + ':package.json']),
    );
    assert.ok(manifest.scripts.test);
    return fix;
  },
);

assert.equal(result.engine, 'deterministic');
assert.ok(result.verified, result.reason);
assert.equal(
  dockerCommands.length,
  4,
  'offline install, typecheck, tests, and re-scan',
);
assert.ok(dockerCommands[0].includes('--ignore-scripts'));
assert.ok(dockerCommands[1].includes('typecheck'));
assert.ok(dockerCommands[2].includes('test'));
assert.ok(
  dockerCommands[3].some((argument) =>
    argument.endsWith('/dist/scan-entry.js'),
  ),
);
assert.notEqual(
  dockerCommands[2][dockerCommands[2].indexOf('--workdir') + 1],
  dockerCommands[3][dockerCommands[3].indexOf('--workdir') + 1],
);
process.stdout.write(
  'Hosted deterministic PV-01 verified without the Codex CLI.\n',
);
