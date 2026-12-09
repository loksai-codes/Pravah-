import { constants } from 'node:fs';
import {
  copyFile,
  cp,
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { z } from 'zod';
import {
  commandEnvironment,
  type Command,
  type CommandResult,
  type RunCommand,
} from './command.js';
import { containerCommand, containerTools } from './container.js';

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
  prismaEnginesDir?: string;
  container?: boolean;
}

const workspaceCache = (cwd: string) => join(cwd, '.cache', 'pravah-tmp');

export function workspaceEnvironment(
  cwd: string,
  source = process.env,
): NodeJS.ProcessEnv {
  const base = commandEnvironment(source);
  for (const variable of Object.keys(base)) {
    if (/^(?:TEMP|TMP|TMPDIR)$/i.test(variable)) delete base[variable];
  }
  const scratch = workspaceCache(cwd);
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
  packageEnv: NodeJS.ProcessEnv = {},
  capture = false,
): Promise<CommandResult> {
  const offlineEnv = {
    CI: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    CHECKPOINT_DISABLE: '1',
    npm_config_offline: 'true',
    npm_config_audit: 'false',
    npm_config_fund: 'false',
    npm_config_update_notifier: 'false',
    YARN_ENABLE_NETWORK: '0',
  };
  if (sandbox.container) {
    const scratch = workspaceCache(sandbox.cwd);
    return containerCommand(
      sandbox,
      program,
      args,
      {
        ...offlineEnv,
        ...packageEnv,
        HOME: scratch,
        TEMP: scratch,
        TMP: scratch,
        TMPDIR: scratch,
        PATH:
          join(containerTools(sandbox.cwd), 'node_modules', '.bin') +
          ':/usr/local/bin:/usr/bin:/bin',
      },
      capture,
    );
  }
  const command: Command = {
    program: sandbox.executable ?? 'codex',
    cwd: sandbox.cwd,
    args: sandboxArgs(sandbox.cwd, program, args),
    timeoutMs: sandbox.deadline - Date.now(),
    env: {
      ...workspaceEnvironment(sandbox.cwd),
      CODEX_HOME: sandbox.codexHome,
      ...offlineEnv,
      ...packageEnv,
    },
    capture,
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
  if (manager === 'pnpm') {
    // Use the pinned JavaScript entry directly. The Windows native launcher
    // needs a writeable global operation lock even for offline installs.
    const pnpm = sandbox.container
      ? join(
          containerTools(sandbox.cwd),
          'node_modules',
          'pnpm',
          'bin',
          'pnpm.cjs',
        )
      : join(
          dirname(createRequire(import.meta.url).resolve('pnpm')),
          'bin',
          'pnpm.cjs',
        );
    const cache = workspaceCache(sandbox.cwd);
    return sandboxCommand(
      sandbox,
      sandbox.container ? 'node' : process.execPath,
      [pnpm, ...args],
      {
        npm_config_store_dir: join(cache, 'pnpm-store'),
        npm_config_cache_dir: join(cache, 'pnpm-cache'),
        npm_config_state_dir: join(cache, 'pnpm-state'),
        npm_config_manage_package_manager_versions: 'false',
        ...(args[0] === 'run' && sandbox.prismaEnginesDir
          ? prismaEnginePaths(sandbox.cwd)
          : {}),
      },
    );
  }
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

function prismaEnginePaths(cwd: string) {
  const directory = join(workspaceCache(cwd), 'prisma-engines');
  return {
    PRISMA_SCHEMA_ENGINE_BINARY: join(
      directory,
      process.platform === 'win32' ? 'schema-engine.exe' : 'schema-engine',
    ),
    PRISMA_QUERY_ENGINE_LIBRARY: join(directory, 'query-engine.node'),
  };
}

async function primePrismaEngines(cwd: string, source: string) {
  const fromTarget = createRequire(join(cwd, 'package.json'));
  const prisma = fromTarget.resolve('prisma/package.json');
  const manifest = fromTarget.resolve('@prisma/engines/package.json', {
    paths: [dirname(prisma)],
  });
  const destination = await realpath(dirname(manifest));
  const local = relative(await realpath(cwd), destination);
  const packageIdentity = z.object({
    name: z.literal('@prisma/engines'),
    version: z.string(),
  });
  const version = async (path: string) =>
    packageIdentity.parse(JSON.parse(await readFile(path, 'utf8'))).version;
  if (
    !local ||
    local.startsWith('..') ||
    isAbsolute(local) ||
    (await version(manifest)) !== (await version(join(source, 'package.json')))
  ) {
    throw new Error(
      'Offline dependency install requires matching Prisma engines.',
    );
  }
  const files = (await readdir(source, { withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map(({ name }) => name);
  const schema = files.filter((name) => /^schema-engine-[\w.-]+$/.test(name));
  const query = files.filter((name) =>
    /^(?:libquery_engine|query_engine)-[\w.-]+\.node$/.test(name),
  );
  if (schema.length !== 1 || query.length !== 1) {
    throw new Error(
      'Offline dependency install requires one matching pair of cached Prisma engine files.',
    );
  }
  const paths = prismaEnginePaths(cwd);
  await mkdir(dirname(paths.PRISMA_SCHEMA_ENGINE_BINARY), { recursive: true });
  await copyFile(
    join(source, schema[0]),
    paths.PRISMA_SCHEMA_ENGINE_BINARY,
    constants.COPYFILE_EXCL,
  );
  await copyFile(
    join(source, query[0]),
    paths.PRISMA_QUERY_ENGINE_LIBRARY,
    constants.COPYFILE_EXCL,
  );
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
    const { PRAVAH_PNPM_STORE_DIR, PNPM_HOME, XDG_DATA_HOME, LOCALAPPDATA } =
      process.env;
    const defaultDataDir = {
      darwin: join(homedir(), 'Library', 'pnpm'),
      win32: LOCALAPPDATA
        ? join(LOCALAPPDATA, 'pnpm')
        : join(homedir(), '.pnpm'),
    };
    const dataDir =
      PNPM_HOME ??
      (XDG_DATA_HOME
        ? join(XDG_DATA_HOME, 'pnpm')
        : process.platform === 'darwin' || process.platform === 'win32'
          ? defaultDataDir[process.platform]
          : join(homedir(), '.local', 'share', 'pnpm'));
    const cachedStore = join(
      PRAVAH_PNPM_STORE_DIR ?? join(dataDir, 'store'),
      'v10',
    );
    const localStore = join(workspaceCache(sandbox.cwd), 'pnpm-store', 'v10');
    let install: CommandResult;
    try {
      try {
        // Package files and indexes are copied so there are no writable links to the host cache.
        await mkdir(localStore, { recursive: true });
        for (const name of ['files', 'index']) {
          await cp(join(cachedStore, name), join(localStore, name), {
            recursive: true,
            dereference: true,
          });
        }
      } catch {
        throw new Error(
          'Offline dependency install requires a readable pnpm 10 store. Set PRAVAH_PNPM_STORE_DIR to the pre-populated store directory.',
        );
      }
      install = await runPackage(sandbox, manager, [
        'install',
        '--frozen-lockfile',
        '--offline',
        '--ignore-scripts',
        '--ignore-pnpmfile',
        '--package-import-method=copy',
      ]);
    } finally {
      await rm(localStore, { recursive: true, force: true, maxRetries: 2 });
    }
    if (
      install.code === 0 &&
      !install.stopped &&
      sandbox.prismaEnginesDir &&
      (manifest.dependencies.prisma || manifest.devDependencies.prisma)
    ) {
      await primePrismaEngines(sandbox.cwd, sandbox.prismaEnginesDir);
    }
    return install;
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
