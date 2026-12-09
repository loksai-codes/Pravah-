import { getDb } from '@pravah/db';
import { claimMs, demoJobId, fixReviewReason, demoToken, installationGrant, installationToken, jobKind, jobResult, maxResultBytes, publication, runMs, validBearer } from '@pravah/api';
import { z } from 'zod';
import { allowedRepo, hostedJobs } from '../../../../../../lib/demo';
import { finishHostedFix, hostedFix, refreshFixAccess } from '../../../../../../lib/hosted-fixes';

const query = z.object({ kind: jobKind, id: demoJobId });
const publicRepo = z.object({ id: z.number().int(), private: z.literal(false), archived: z.literal(false) });

async function job(kind: 'scan' | 'fix', id: string) {
  const db = await getDb();
  if (kind === 'scan') {
    const scan = await db.scan.findUnique({ where: { id }, include: { repo: true } });
    return scan && { row: scan, repo: scan.repo, target: null };
  }
  const fix = await hostedFix(db, id);
  return fix && { row: fix, repo: fix.finding.scan.repo, target: {
    commit: fix.finding.scan.commitSha, checkId: fix.finding.checkId, file: fix.finding.file,
    line: fix.finding.line, explanation: fix.finding.explanation,
  } };
}

async function input(request: Request, limit: number): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

type Context = { params: Promise<{ kind: string; id: string }> };
async function authorized(request: Request, params: Context['params'], purpose: 'claim' | 'publish' | 'result') {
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
  if (!entry || !allowedRepo(entry.repo)) return respond(404);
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
  return Response.json({ protocol: 2, repo: repo.fullName, base: repo.defaultBranch, target, token: readToken }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const key = await authorized(request, params, 'publish');
  if (key?.kind !== 'fix') return respond(401);
  const payload = publication.safeParse(await input(request, 4096));
  if (!payload.success) return respond(400);
  const { id } = key;
  const db = await getDb();
  const fix = await hostedFix(db, id);
  if (!fix) return respond(404);
  const { repo, commitSha } = fix.finding.scan;
  if (!allowedRepo(repo) || !commitSha) return respond(404);
  if (fix.status !== 'running' || !fix.startedAt || Date.now() - fix.startedAt.getTime() >= runMs) return respond(409);

  try {
    if (!await refreshFixAccess(repo, repo.user.githubId)) return respond(403);
    const branch = 'pravah/fix-' + id;
    const { commit, base, baseCommit, behaviour, ...metadata } = payload.data;
    const reviewReason = fixReviewReason(fix.finding.checkId, behaviour);
    if (commit === commitSha || baseCommit !== commitSha || base !== repo.defaultBranch) return respond(409);
    const grant = await installationGrant(repo, 'push');
    const reserved = await db.$transaction(async (tx) => {
      const updated = await tx.fixAttempt.updateMany({ where: {
        id, status: 'running', startedAt: { gt: new Date(Date.now() - runMs) }, publicationCommit: null,
      }, data: { branch, publicationCommit: commit, publicationBase: base, pushGrantExpiresAt: grant.expiresAt, reviewReason,
        behaviourVerified: behaviour?.passed === true && reviewReason === null, ...metadata } });
      if (updated.count) await tx.auditLog.create({ data: { actor: repo.userId, target: id, action: 'fix.publication-reserved' } });
      return updated.count > 0;
    });
    if (!reserved) return respond(409);
    return Response.json({ branch, token: grant.token }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return respond(503);
  }
}

export async function PUT(request: Request, { params }: Context) {
  const key = await authorized(request, params, 'result');
  if (!key) return respond(401);
  const payload = jobResult.safeParse(await input(request, maxResultBytes));
  if (!payload.success) return respond(400);
  const { kind, id } = key;
  const result = payload.data;
  if (result.status !== 'failed' && result.status !== kind) return respond(400);
  const entry = await job(kind, id);
  if (!entry || !allowedRepo(entry.repo)) return respond(404);
  if (result.status === 'fix') {
    try {
      const outcome = await finishHostedFix(id);
      return respond(outcome === 'verified' ? 204 : outcome === 'forbidden' ? 403 : 409);
    } catch {
      return respond(503);
    }
  }
  const db = await getDb();
  return db.$transaction(async (tx) => {
    const where = { id, status: 'running', startedAt: { gt: new Date(Date.now() - runMs) } } as const;
    const data = { status: result.status === 'failed' ? 'failed' : 'verified', finishedAt: new Date() } as const;
    if (kind === 'fix' && result.status === 'failed') {
      const interrupted = await tx.fixAttempt.updateMany({ where: { ...where, publicationCommit: { not: null } },
        data: { status: 'failed', interruptedAt: data.finishedAt, finishedAt: data.finishedAt } });
      if (interrupted.count) {
        await tx.auditLog.create({ data: { actor: entry.repo.userId, target: id, action: 'fix.interrupted' } });
        return respond(204);
      }
    }
    const updated = kind === 'scan' ? await tx.scan.updateMany({ where, data }) :
      await tx.fixAttempt.updateMany({ where: { ...where, publicationCommit: null },
        data: { ...data, ...(result.status === 'failed' && result.failureCode ? { failureCode: result.failureCode } : {}) } });
    if (!updated.count) return respond(409);
    if (result.status === 'scan') {
      const { nodes, fields, edges, findings, ...summary } = result.report;
      await tx.scan.update({ where: { id }, data: {
        ...summary, graphNodes: nodes, fields: { createMany: { data: fields } },
        edges: { createMany: { data: edges } }, findings: { createMany: { data: findings } },
      } });
    }
    await tx.auditLog.create({ data: { actor: entry.repo.userId, target: id, action: kind + '.' + data.status } });
    return respond(204);
  });
}
