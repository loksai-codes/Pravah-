import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fixReviewReason, installationToken, maxResultBytes, maxStoredEdges, maxStoredFields, publishFix, sha, type fixFailureCode, type scanResult } from '@pravah/api';
import { checkRepo, type ReadinessReport } from '@pravah/checks';
import { getLocalDb, type Repo } from '@pravah/db';
import { fixCheckSchema, fixRepo } from '@pravah/fixer';
import { commandEnvironment } from '@pravah/verifier';
import { Octokit } from '@octokit/rest';
import type { z } from 'zod';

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
  return boundedScanResult(report, sha.parse(await git(path, ['rev-parse', 'HEAD'])));
}

export function boundedScanResult(report: ReadinessReport, commitSha: string) {
  const locations = new Set(report.findings.flatMap(({ evidence }) =>
    evidence.map(({ file, line }) => JSON.stringify([file, line])),
  ));
  const kinds = new Map(report.graph.nodes.map(({ id, kind }) => [id, kind]));
  const idsByNode = new Map(report.graph.nodes.map(({ id }, index) => [id, String(index)]));
  const riskyEdges: z.infer<typeof scanResult>['edges'] = [];
  const otherEdges: typeof riskyEdges = [];
  for (const { source, target, field, evidence } of report.graph.edges) {
    const match = evidence.find(({ file, line }) => locations.has(JSON.stringify([file, line])));
    const location = match ?? evidence.at(-1);
    const fromNode = idsByNode.get(source);
    const toNode = idsByNode.get(target);
    if (fromNode === undefined || toNode === undefined) continue;
    const edge = {
      fromNode, toNode, field: field.slice(0, 500), kind: kinds.get(target) ?? 'sink',
      file: location?.file, line: location?.line, risky: !!match,
    } as const;
    const bucket = match ? riskyEdges : otherEdges;
    if (bucket.length < maxStoredEdges) bucket.push(edge);
  }
  const edges = [...riskyEdges, ...otherEdges].slice(0, maxStoredEdges);
  const fields = report.classifications.slice(0, maxStoredFields).map(({ model, name, category, confidence }) => ({
    model: model.slice(0, 500), field: name.slice(0, 500), category, confidence,
  }));
  const findings = report.findings.map(({ checkId, severity, file, line, explanation, evidence }) => ({
    checkId, severity, file, line, explanation: explanation.slice(0, 500),
    evidence: evidence.slice(0, 16).map(({ file, line }) => ({ file, line })),
  }));
  function result() {
    const ids = new Set(edges.flatMap(({ fromNode, toNode }) => [fromNode, toNode]));
    const complete = edges.length === report.graph.edges.length && report.graph.nodes.length <= maxStoredEdges;
    const nodes = report.graph.nodes.flatMap(({ kind, label }, index) => complete || ids.has(String(index))
      ? [{ id: String(index), kind, label: label.slice(0, 160) }] : []);
    return {
      commitSha,
      score: report.readiness.score,
      coverage: { scannerVersion: report.scannerVersion, checks: report.checks.map(({ id, status }) => ({ id, status })), diagnostics: report.diagnostics.length },
      graphTruncated: edges.length < report.graph.edges.length || nodes.length < report.graph.nodes.length,
      nodes, fields, edges, findings,
    };
  }
  let bounded = result();
  while (Buffer.byteLength(JSON.stringify({ status: 'scan', report: bounded })) > maxResultBytes) {
    if (fields.length) fields.length = Math.floor(fields.length / 2);
    else if (edges.length) edges.length = Math.floor(edges.length / 2);
    else {
      if (!findings.some(({ evidence }) => evidence.length)) throw new Error('Scan summary exceeds its byte limit.');
      for (const finding of findings) finding.evidence.length = Math.floor(finding.evidence.length / 2);
    }
    bounded = result();
  }
  return bounded;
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
    let failureCode: z.infer<typeof fixFailureCode> | undefined;
    try {
      const target = await db.finding.findUniqueOrThrow({ where: { id: finding.id }, include: { scan: { include: { repo: true } } } });
      const repo = target.scan.repo;
      if (!repo.canFix) throw new Error('Repository write access is required.');
      await withClone(repo, await installationToken(repo), async (path) => {
        const base = sha.parse(target.scan.commitSha);
        if (await git(path, ['rev-parse', 'HEAD']) !== base) {
          failureCode = 'stale-base';
          throw new Error('Run a fresh scan.');
        }
        await git(path, ['remote', 'remove', 'origin']);
        const result = await fixRepo(path, {
          check: fixCheckSchema.parse(target.checkId),
          logPath: join(path, '.git', 'pravah-attempt.jsonl'),
        });
        await db.fixAttempt.update({ where: { id: attemptId }, data: {
          model: result.model, engine: result.engine, effort: result.effort, branch: result.branch, ciStatus: result.verified ? 'success' : 'failure',
        } });
        if (!result.verified || !result.branch || !result.commit) {
          if (result.reason.startsWith('Unsupported pattern:')) failureCode = 'unsupported-pattern';
          throw new Error('Fix verification failed.');
        }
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
        if (remoteHead.split('\t')[0] !== base) {
          failureCode = 'stale-base';
          throw new Error('Run a fresh scan.');
        }
        const token = await installationToken(repo, true);
        await git(path, ['push', '--porcelain', '--', remote, commit + ':refs/heads/' + branch], token);
        const reviewReason = fixReviewReason(target.checkId, result.behaviour);
        const prUrl = await publishFix(new Octokit({ auth: token }), {
          fullName: repo.fullName, branch, base: repo.defaultBranch, commit, evidenceCommit: base,
          checkId: target.checkId, explanation: target.explanation, file: target.file, line: target.line,
          review: reviewReason ?? undefined,
        });
        await db.fixAttempt.update({ where: { id: attemptId }, data: {
          status: 'verified', branch, verified: reviewReason === null, prUrl, finishedAt: new Date(),
          reviewReason, behaviourVerified: result.behaviour?.passed === true && reviewReason === null,
        } });
      });
    } catch {
      await db.fixAttempt.updateMany({ where: { id: attemptId }, data: { status: 'failed', finishedAt: new Date(), failureCode } });
    }
  },
};
