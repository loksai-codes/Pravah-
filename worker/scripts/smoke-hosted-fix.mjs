import assert from 'node:assert/strict';
import { join } from 'node:path';
import process from 'node:process';
import { fixRepo } from '@pravah/fixer';
import { runCommand } from '@pravah/verifier';

const worktree = process.argv[2];
assert.ok(worktree && process.env.PRAVAH_HOSTED_VERIFIER_PATH);
const verifierCanary = 'ci-verifier-secret-canary';
process.env.PRAVAH_WORKER_SECRET = verifierCanary;

const dockerCommands = [];
const result = await fixRepo(worktree, {
  check: 'PV-01',
  env: { ...process.env, PRAVAH_FIX_ENGINE: 'deterministic' },
  hostedVerifierPath: process.env.PRAVAH_HOSTED_VERIFIER_PATH,
  logPath: join(worktree, '.git', 'pravah-attempt.jsonl'),
  run(command) {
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
        command.args.includes('--cpus') && command.args.includes('--memory'),
      );
      assert.ok(
        !command.args.some((argument) => argument.includes(verifierCanary)),
      );
      assert.equal(command.env.PRAVAH_WORKER_SECRET, undefined);
      dockerCommands.push(command.args);
    }
    return runCommand(command);
  },
});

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
process.stdout.write('Hosted deterministic PV-01 verified without the Codex CLI.\n');
