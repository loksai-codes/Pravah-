import { randomUUID } from 'node:crypto';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { CommandResult } from './command.js';
import type { Sandbox } from './sandbox.js';

// Node 22 matches the hosted ChaiCart worker. Use the Linux amd64 manifest.
export const hostedVerifierImage =
  'node:22.23.2-bookworm@sha256:87a4f951f28b85d189df365d24c479d3bdb70be77c1ff5c9029db2ef67e251ac';

export const containerTools = (cwd: string) =>
  join(cwd, '.cache', 'pravah-verifier');

export async function stageContainerTools(cwd: string, source: string) {
  const destination = containerTools(cwd);
  await mkdir(join(cwd, '.cache'), { recursive: true });
  await mkdir(destination);
  await cp(source, destination, { recursive: true, verbatimSymlinks: true });
}

export async function containerCommand(
  sandbox: Sandbox,
  program: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  capture: boolean,
): Promise<CommandResult> {
  const uid = process.getuid?.();
  const gid = process.getgid?.();
  if (!uid || !gid || process.platform !== 'linux')
    throw new Error('The hosted verifier requires a non-root Linux runner.');

  const timeoutMs = sandbox.deadline - Date.now();
  if (timeoutMs <= 0) return { code: null, stdout: '', stopped: 'timeout' };
  const name = 'pravah-verifier-' + randomUUID();
  // An empty HOME avoids Docker client configuration that can inject proxy credentials.
  const dockerEnv = { PATH: process.env.PATH, HOME: '/nonexistent' };
  const result = await sandbox.run({
    program: 'docker',
    args: [
      'run',
      '--rm',
      '--name',
      name,
      '--pull=never',
      '--network',
      'none',
      '--user',
      uid + ':' + gid,
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges',
      '--read-only',
      '--init',
      '--cpus',
      '2',
      '--memory',
      '4g',
      '--memory-swap',
      '4g',
      '--pids-limit',
      '256',
      '--mount',
      'type=bind,source=' + sandbox.cwd + ',target=' + sandbox.cwd,
      '--workdir',
      sandbox.cwd,
      ...Object.entries(env).flatMap(([key, value]) => [
        '--env',
        key + '=' + value,
      ]),
      hostedVerifierImage,
      'timeout',
      '--signal=KILL',
      String(timeoutMs / 1000) + 's',
      program,
      ...args,
    ],
    cwd: sandbox.cwd,
    env: dockerEnv,
    timeoutMs,
    capture,
  });
  if (result.stopped) {
    // Killing the Docker client alone can leave the container running.
    await sandbox.run({
      program: 'docker',
      args: ['rm', '--force', name],
      cwd: sandbox.cwd,
      env: dockerEnv,
      timeoutMs: 10_000,
    });
  }
  return result;
}
