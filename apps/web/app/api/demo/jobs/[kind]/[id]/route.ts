import { getDb } from '@pravah/db';
import { claimMs, demoJobId, demoToken, installationToken, jobKind, jobResult, maxResultBytes, runMs, validBearer } from '@pravah/api';
import { z } from 'zod';
import { allowedRepo, hostedJobs } from '../../../../../../lib/demo';

const query = z.object({ kind: jobKind, id: demoJobId });
const publicRepo = z.object({ id: z.number().int(), private: z.literal(false), archived: z.literal(false) });

async function job(kind: 'scan' | 'fix', id: string) {
  const db = await getDb();
  if (kind === 'scan') {
    const scan = await db.scan.findUnique({ where: { id }, include: { repo: true } });
    return scan && { row: scan, repo: scan.repo, target: null };
  }
  const fix = await db.fixAttempt.findUnique({ where: { id }, include: { finding: { include: { scan: { include: { repo: true } } } } } });
  return fix && { row: fix, repo: fix.finding.scan.repo, target: {
    commit: fix.finding.scan.commitSha, checkId: fix.finding.checkId, file: fix.finding.file,
    line: fix.finding.line, explanation: fix.finding.explanation,
  } };
}

async function input(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > maxResultBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return jobResult.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch {
    return null;
  }
}

type Context = { params: Promise<{ kind: string; id: string }> };
async function authorized(request: Request, params: Context['params'], purpose: 'claim' | 'result') {
  const parsed = query.safeParse(await params);
  const secret = process.env.PRAVAH_WORKER_SECRET;
  if (!hostedJobs || !parsed.success || !secret || secret.length < 32) return null;
  const { kind, id } = parsed.data;
  return validBearer(request.headers.get('authorization'), demoToken(secret, purpose, kind, id)) ? parsed.data : null;
}
const respond = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request: Request, { params }: Context) {
  const key = await authorized(request, params, 'claim');
  if (!key) return respond(401);
  const { kind, id } = key;
  const entry = await job(kind, id);
  if (!entry || !allowedRepo(entry.repo) || (kind === 'fix' && !entry.repo.canFix)) return respond(404);
  const { row, repo, target } = entry;
  if (row.status !== 'queued' || Date.now() - row.createdAt.getTime() >= claimMs) return respond(409);

  const readToken = await installationToken(repo);
  const response = await fetch('https://api.github.com/repos/' + repo.fullName, {
    headers: { Authorization: 'Bearer ' + readToken, Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000), redirect: 'error',
  });
  if (!response.ok) return respond(503);
  const publicInfo = publicRepo.safeParse(await response.json());
  if (!publicInfo.success || String(publicInfo.data.id) !== repo.githubRepoId) return respond(403);
  const now = new Date();
  const where = { id, status: 'queued', createdAt: { gt: new Date(now.getTime() - claimMs) } } as const;
  const data = { status: 'running', startedAt: now } as const;
  const db = await getDb();
  const claim = kind === 'scan' ? await db.scan.updateMany({ where, data }) : await db.fixAttempt.updateMany({ where, data });
  if (claim.count !== 1) return respond(409);
  const token = kind === 'fix' ? await installationToken(repo, true) : readToken;
  return Response.json({ repo: repo.fullName, base: repo.defaultBranch, target, token }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PUT(request: Request, { params }: Context) {
  const key = await authorized(request, params, 'result');
  if (!key) return respond(401);
  const payload = await input(request);
  if (!payload?.success) return respond(400);
  const { kind, id } = key;
  const result = payload.data;
  if (result.status !== 'failed' && result.status !== kind) return respond(400);
  const entry = await job(kind, id);
  if (!entry || !allowedRepo(entry.repo)) return respond(404);
  if (result.status === 'fix') {
    const prefix = 'https://github.com/' + entry.repo.fullName + '/pull/';
    if (!result.prUrl.startsWith(prefix) || !/^[1-9][0-9]*$/.test(result.prUrl.slice(prefix.length))) return respond(400);
  }
  const db = await getDb();
  return db.$transaction(async (tx) => {
    const where = { id, status: 'running', startedAt: { gt: new Date(Date.now() - runMs) } } as const;
    const data = { status: result.status === 'failed' ? 'failed' : 'verified', finishedAt: new Date() } as const;
    const updated = kind === 'scan' ? await tx.scan.updateMany({ where, data }) : await tx.fixAttempt.updateMany({ where, data });
    if (!updated.count) return respond(409);
    if (result.status === 'scan') {
      const { nodes, fields, edges, findings, ...summary } = result.report;
      await tx.scan.update({ where: { id }, data: {
        ...summary, graphNodes: nodes, fields: { createMany: { data: fields } },
        edges: { createMany: { data: edges } }, findings: { createMany: { data: findings } },
      } });
    }
    if (result.status === 'fix') {
      const { branch, prUrl, model, engine, effort } = result;
      await tx.fixAttempt.update({ where: { id }, data: { branch, prUrl, model, engine, effort, verified: true, ciStatus: 'success' } });
    }
    await tx.auditLog.create({ data: { actor: entry.repo.userId, target: id, action: kind + '.' + data.status } });
    return respond(204);
  });
}
