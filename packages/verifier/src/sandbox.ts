import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  commandEnvironment,
  type Command,
  type CommandResult,
  type RunCommand,
} from './command.js';

export const networkOff = 'sandbox_workspace_write.network_access=false';
export const workspaceRoots = 'sandbox_workspace_write.writable_roots=[]';
export const workspaceTemp = [
  'sandbox_workspace_write.exclude_tmpdir_env_var=true',
  'sandbox_workspace_write.exclude_slash_tmp=true',
];

export interface Sandbox {
  cwd: string;
  deadline: number;
  run: RunCommand;
  codexHome: string;
  executable?: string;
}

export function workspaceEnvironment(
  cwd: string,
  source = process.env,
): NodeJS.ProcessEnv {
  const base = commandEnvironment(source);
  for (const variable of Object.keys(base)) {
    if (/^(?:TEMP|TMP|TMPDIR)$/i.test(variable)) delete base[variable];
  }
  const scratch = join(cwd, '.cache', 'pravah-tmp');
  return { ...base, TEMP: scratch, TMP: scratch, TMPDIR: scratch };
}

export function sandboxArgs(
  cwd: string,
  program: string,
  args: readonly string[],
  platform = process.platform,
) {
  const backend =
    platform === 'win32' ? [] : platform === 'darwin' ? ['macos'] : ['linux'];
  return [
    'sandbox',
    ...backend,
    '-P',
    ':workspace',
    '-C',
    cwd,
    '-c',
    networkOff,
    '-c',
    workspaceRoots,
    ...workspaceTemp.flatMap((setting) => ['-c', setting]),
    '--',
    program,
    ...args,
  ];
}

export function sandboxCommand(
  sandbox: Sandbox,
  program: string,
  args: readonly string[],
): Promise<CommandResult> {
  const command: Command = {
    program: sandbox.executable ?? 'codex',
    cwd: sandbox.cwd,
    args: sandboxArgs(sandbox.cwd, program, args),
    timeoutMs: sandbox.deadline - Date.now(),
    env: {
      ...workspaceEnvironment(sandbox.cwd),
      CODEX_HOME: sandbox.codexHome,
      CI: '1',
      NEXT_TELEMETRY_DISABLED: '1',
      CHECKPOINT_DISABLE: '1',
      npm_config_offline: 'true',
      npm_config_audit: 'false',
      npm_config_fund: 'false',
      npm_config_update_notifier: 'false',
      YARN_ENABLE_NETWORK: '0',
    },
  };
  return sandbox.run(command);
}

const manifestSchema = z.object({
  packageManager: z.string().optional(),
  scripts: z.record(z.string(), z.string()).default({}),
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
  optionalDependencies: z.record(z.string(), z.string()).default({}),
  workspaces: z
    .union([z.array(z.string()), z.object({ packages: z.array(z.string()) })])
    .optional(),
});

export async function readManifest(cwd: string) {
  return manifestSchema.parse(
    JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8')),
  );
}
export type Manifest = Awaited<ReturnType<typeof readManifest>>;
type Manager = 'pnpm' | 'npm' | 'yarn';

export function managerFor(
  manifest: Manifest,
  files: readonly string[],
): Manager {
  const declared = manifest.packageManager?.split('@')[0];
  if (declared === 'pnpm' || declared === 'npm' || declared === 'yarn')
    return declared;
  if (declared)
    throw new Error('Unsupported package manager for local verification.');
  if (files.includes('pnpm-lock.yaml')) return 'pnpm';
  if (files.includes('yarn.lock')) return 'yarn';
  return 'npm';
}

function runPackage(sandbox: Sandbox, manager: Manager, args: string[]) {
  if (process.platform !== 'win32')
    return sandboxCommand(sandbox, manager, args);
  // The command word and every argument come from this module, never project text.
  return sandboxCommand(sandbox, 'cmd.exe', [
    '/d',
    '/s',
    '/c',
    [manager, ...args].join(' '),
  ]);
}

export function packageScript(
  sandbox: Sandbox,
  manager: Manager,
  script: 'typecheck' | 'test',
) {
  return runPackage(sandbox, manager, ['run', script]);
}

export async function prepareDependencies(
  sandbox: Sandbox,
  manifest: Manifest,
  manager: Manager,
  files: readonly string[],
): Promise<CommandResult> {
  if (
    !manifest.workspaces &&
    !files.includes('pnpm-workspace.yaml') &&
    Object.keys({
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.optionalDependencies,
    }).length === 0
  ) {
    return { code: 0, stdout: '' };
  }
  const locked =
    manager === 'pnpm'
      ? files.includes('pnpm-lock.yaml')
      : manager === 'npm'
        ? files.includes('package-lock.json') ||
          files.includes('npm-shrinkwrap.json')
        : files.includes('yarn.lock');
  if (!locked)
    throw new Error('A lockfile is required to prepare dependencies offline.');
  if (manager === 'pnpm') {
    return runPackage(sandbox, manager, [
      'install',
      '--frozen-lockfile',
      '--offline',
      '--ignore-scripts',
    ]);
  }
  if (manager === 'npm')
    return runPackage(sandbox, manager, [
      'ci',
      '--offline',
      '--ignore-scripts',
    ]);
  const classic =
    manifest.packageManager?.startsWith('yarn@1.') ??
    (await readFile(join(sandbox.cwd, 'yarn.lock'), 'utf8')).startsWith(
      '# yarn lockfile v1',
    );
  return runPackage(
    sandbox,
    manager,
    classic
      ? ['install', '--frozen-lockfile', '--offline', '--ignore-scripts']
      : ['install', '--immutable', '--mode=skip-build'],
  );
}
