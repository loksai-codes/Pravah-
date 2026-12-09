import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { installationToken, publishFix, sha } from '@pravah/api';
import { checkRepo } from '@pravah/checks';
import { getLocalDb, type Repo } from '@pravah/db';
import { fixCheckSchema, fixRepo } from '@pravah/fixer';
import { commandEnvironment } from '@pravah/verifier';
import { Octokit } from '@octokit/rest';

export interface JobRunner {
  runScan(repo: Repo, scanId: string): Promise<void>;
  runFix(finding: { id: string }, attemptId: string): Promise<void>;
}

const execute = promisify(execFile);
export async function git(cwd: string, args: string[], token?: string) {
  const env = {
    ...commandEnvironment(),
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    GIT_CONFIG_COUNT: token ? '2' : '1',
    GIT_CONFIG_KEY_0: 'http.followRedirects',
    GIT_CONFIG_VALUE_0: 'false',
    GIT_CONFIG_KEY_1: token ? 'http.https://github.com/.extraheader' : undefined,
    GIT_CONFIG_VALUE_1: token
      ? 'Authorization: Basic ' + Buffer.from('x-access-token:' + token).toString('base64')
      : undefined,
  };
  try {
    const { stdout } = await execute('git', args, { cwd, env, timeout: 120_000, maxBuffer: 256 * 1024, windowsHide: true });
    return stdout.trim();
  } catch {
    throw new Error('Git operation failed.');
  }
}

export async function withClone<T>(
  repo: Pick<Repo, 'fullName' | 'defaultBranch'>,
  token: string | undefined,
  task: (path: string) => Promise<T>,
) {
  if (!/^[\w-]+\/[\w.-]+$/.test(repo.fullName)) throw new Error('Invalid repository.');
  const scratch = await mkdtemp(join(tmpdir(), 'pravah-job-'));
  const clone = join(scratch, 'repo');
  try {
    await git(scratch, ['clone', '--depth', '1', '--single-branch', '--branch', repo.defaultBranch, '--',
      'https://github.com/' + repo.fullName + '.git', 'repo'], token);
    return await task(clone);
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function scanResultFor(path: string) {
  const report = await checkRepo(path, { env: {} });
  const locations = new Set(report.findings.flatMap(({ evidence }) =>
    evidence.map(({ file, line }) => JSON.stringify([file, line])),
  ));
  const kinds = new Map(report.graph.nodes.map(({ id, kind }) => [id, kind]));
  return {
    commitSha: sha.parse(await git(path, ['rev-parse', 'HEAD'])),
    score: report.readiness.score,
    nodes: report.graph.nodes.map(({ id, kind, label }) => ({ id, kind, label })),
    fields: report.classifications.map(({ model, name, category, confidence }) => ({ model, field: name, category, confidence })),
    edges: report.graph.edges.map(({ source, target, field, evidence }) => ({
      fromNode: source, toNode: target, field, kind: kinds.get(target) ?? 'sink',
      file: evidence.at(-1)?.file, line: evidence.at(-1)?.line,
      risky: evidence.some(({ file, line }) => locations.has(JSON.stringify([file, line]))),
    })),
    findings: report.findings.map(({ checkId, severity, file, line, explanation, evidence }) => ({
      checkId, severity, file, line, explanation, evidence: evidence.map(({ file, line }) => ({ file, line })),
    })),
  };
}

export const localRunner: JobRunner = {
  async runScan(repo, scanId) {
    const db = getLocalDb();
    try {
      await withClone(repo, await installationToken(repo), async (path) => {
        const { nodes, fields, edges, findings, ...summary } = await scanResultFor(path);
        await db.scan.update({ where: { id: scanId }, data: {
          status: 'verified', finishedAt: new Date(), ...summary, graphNodes: nodes,
          fields: { createMany: { data: fields } },
          edges: { createMany: { data: edges } },
          findings: { createMany: { data: findings } },
        } });
      });
    } catch {
      await db.scan.updateMany({ where: { id: scanId }, data: { status: 'failed', finishedAt: new Date() } });
    }
  },
  async runFix(finding, attemptId) {
    const db = getLocalDb();
    try {
      const target = await db.finding.findUniqueOrThrow({ where: { id: finding.id }, include: { scan: { include: { repo: true } } } });
      const repo = target.scan.repo;
      if (!repo.canFix) throw new Error('Repository write access is required.');
      await withClone(repo, await installationToken(repo), async (path) => {
        const base = sha.parse(target.scan.commitSha);
        if (await git(path, ['rev-parse', 'HEAD']) !== base) throw new Error('Run a fresh scan.');
        await git(path, ['remote', 'remove', 'origin']);
        const result = await fixRepo(path, {
          check: fixCheckSchema.parse(target.checkId),
          logPath: join(path, '.git', 'pravah-attempt.jsonl'),
        });
        await db.fixAttempt.update({ where: { id: attemptId }, data: {
          model: result.model, engine: result.engine, effort: result.effort, branch: result.branch, ciStatus: result.verified ? 'success' : 'failure',
        } });
        if (!result.verified || !result.branch || !result.commit) throw new Error('Fix verification failed.');
        const commit = sha.parse(result.commit);
        const branch = result.branch + '-' + attemptId;
        if (!/^pravah\/fix-[a-z0-9-]+$/.test(branch)) throw new Error('Invalid fix branch.');
        const current = await db.repo.findFirst({
          where: { id: repo.id, canFix: true, installationId: repo.installationId, fullName: repo.fullName,
            defaultBranch: repo.defaultBranch },
        });
        if (!current) throw new Error('Repository access changed.');
        const remote = 'https://github.com/' + repo.fullName + '.git';
        const remoteHead = await git(path, ['ls-remote', '--exit-code', '--refs', '--',
          remote, 'refs/heads/' + repo.defaultBranch], await installationToken(repo));
        if (remoteHead.split('\t')[0] !== base) throw new Error('Run a fresh scan.');
        const token = await installationToken(repo, true);
        await git(path, ['push', '--porcelain', '--', remote, commit + ':refs/heads/' + branch], token);
        const prUrl = await publishFix(new Octokit({ auth: token }), {
          fullName: repo.fullName, branch, base: repo.defaultBranch, commit, evidenceCommit: base,
          checkId: target.checkId, explanation: target.explanation, file: target.file, line: target.line,
        });
        await db.fixAttempt.update({ where: { id: attemptId }, data: {
          status: 'verified', branch, verified: true, prUrl, finishedAt: new Date(),
        } });
      });
    } catch {
      await db.fixAttempt.updateMany({ where: { id: attemptId }, data: { status: 'failed', finishedAt: new Date() } });
    }
  },
};
