import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Project, ts } from 'ts-morph';
import { parse } from 'yaml';
import { z } from 'zod';
import { FileAnalysis } from './extractors/ast.js';
import { extractPrisma } from './extractors/prisma.js';
import { actionPaths, extractRoutes } from './extractors/routes.js';
import {
  extractSinks,
  sinkConfigSchema,
  type SinkConfig,
} from './extractors/sinks.js';
import { extractStores } from './extractors/stores.js';
import { fileSignals, retentionInCode } from './extractors/signals.js';
import { inventorySchema, type Inventory } from './schema.js';

const packageMetadata = z.object({ version: z.string() });
export const scannerVersion = packageMetadata.parse(
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')),
).version;

const skippedDirectories = new Set([
  '.git',
  'node_modules',
  '.next',
  '.turbo',
  '.cache',
  '.output',
  '.vercel',
  'dist',
  'build',
  'coverage',
  'out',
  'vendor',
]);
const typescriptFile = /\.[cm]?tsx?$/i;
const signalFile = /\.(?:md(?:own|x)?|ya?ml|json|tf|conf|toml)$/i;
const ignoredSignalFiles = new Set([
  'pnpm-lock.yaml',
  'package-lock.json',
  'npm-shrinkwrap.json',
]);
const aliasesSchema = z.object({
  compilerOptions: z
    .object({
      baseUrl: z.string().optional(),
      paths: z.record(z.string(), z.array(z.string())).optional(),
    })
    .optional(),
});

function* repoFiles(root: string, relative = ''): Iterable<string> {
  const entries = readdirSync(join(root, relative), { withFileTypes: true });
  for (const entry of entries.sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )) {
    if (entry.isSymbolicLink()) continue;
    const file = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory() && !skippedDirectories.has(entry.name))
      yield* repoFiles(root, file);
    if (entry.isFile()) yield file;
  }
}

function commitSha(root: string) {
  try {
    const sha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 2000,
      windowsHide: true,
    }).trim();
    if (/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha)) return sha;
  } catch {
    // A directory without a Git commit still has a useful inventory.
  }
  return null;
}

export async function scanRepo(
  repoPath: string,
  options: { sinkConfig?: SinkConfig } = {},
): Promise<Inventory> {
  const root = resolve(repoPath);
  if (!statSync(root).isDirectory())
    throw new Error('The scan target must be a directory.');
  const paths = [...repoFiles(root)];
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const config = sinkConfigSchema.parse(
    options.sinkConfig ??
      parse(readFileSync(new URL('../sinks.yaml', import.meta.url), 'utf8')),
  );
  // Read alias mappings as data. Do not load repository TypeScript plugins or dependencies.
  const aliases = paths.includes('tsconfig.json')
    ? aliasesSchema.safeParse(
        ts.parseConfigFileTextToJson('tsconfig.json', read('tsconfig.json'))
          .config,
      )
    : undefined;
  const compiler = aliases?.success ? aliases.data.compilerOptions : undefined;
  const project = new Project({
    useInMemoryFileSystem: true,
    skipFileDependencyResolution: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.Preserve,
      types: [],
      baseUrl: '/' + (compiler?.baseUrl ?? ''),
      paths: compiler?.paths,
    },
  });
  for (const file of paths.filter((file) => typescriptFile.test(file))) {
    project.createSourceFile('/' + file, read(file));
  }

  const { models, diagnostics } = await extractPrisma(
    paths
      .filter((file) => file.endsWith('.prisma'))
      .map((file) => [file, read(file)]),
  );
  const routes: Inventory['routes'] = [];
  const writes: Inventory['writes'] = [];
  const reads: NonNullable<Inventory['reads']> = [];
  const sinks: Inventory['sinks'] = [];
  const retention: Inventory['diagnostics'] = [];
  const runbook: Inventory['diagnostics'] = [];
  const analyses = project
    .getSourceFiles()
    .filter(
      (file) =>
        !file.isDeclarationFile() &&
        !/\.(?:test|spec)\.[cm]?tsx?$/.test(file.getBaseName()),
    )
    .map((file) => new FileAnalysis(file));
  const actions = actionPaths(analyses);
  for (const analysis of analyses) {
    routes.push(...extractRoutes(analysis, actions));
    const operations = extractStores(analysis, models);
    writes.push(...operations.writes);
    reads.push(...operations.reads);
    sinks.push(...extractSinks(analysis, config));
    retention.push(...retentionInCode(analysis));
  }
  for (const file of paths.filter(
    (file) =>
      !ignoredSignalFiles.has(file.split('/').at(-1) ?? '') &&
      (signalFile.test(file) ||
        /(^|\/)logrotate(?:\.d\/|$)/i.test(file) ||
        /(?:^|\/)docs\/.*\.(?:txt|rst|adoc)$/i.test(file)),
  )) {
    const signals = fileSignals(file, read(file));
    retention.push(...signals.retention);
    runbook.push(...signals.runbook);
  }

  const deletePaths = [
    ...new Set([
      ...models.map((model) => model.name),
      ...writes.map((write) => write.model),
    ]),
  ].map((model) => {
    const deletions = writes.filter(
      (fact) =>
        fact.model === model &&
        (fact.operation === 'delete' || fact.operation === 'deleteMany'),
    );
    return { model, present: deletions.length > 0, evidence: deletions };
  });
  return inventorySchema.parse({
    scannerVersion,
    commitSha: commitSha(root),
    models,
    routes,
    writes,
    reads,
    sinks,
    deletePaths,
    signals: {
      logRetention: { present: retention.length > 0, evidence: retention },
      incidentRunbook: { present: runbook.length > 0, evidence: runbook },
    },
    diagnostics,
  });
}

export { inventorySchema, type Inventory } from './schema.js';
export type {
  Evidence,
  RouteFact,
  StoreFact,
  SinkFact,
  ModelFact,
  ReadFact,
} from './schema.js';
