import { getDb } from '@pravah/db';
import { claimMs, runMs } from '@pravah/api';
import { z } from 'zod';
import { currentUser } from '../../../lib/auth';
import { allowRequest, origin, recordId } from '../../../lib/security';
import { allowedRepo, dispatchJob, displayStatus, hostedJobs } from '../../../lib/demo';
import { finishHostedFix, refreshFixAccess } from '../../../lib/hosted-fixes';

const form = z.discriminatedUnion('action', [
  z.object({ action: z.literal('scan'), id: recordId }),
  z.object({ action: z.literal('fix'), id: recordId }),
  z.object({ action: z.literal('delete-account') }),
]);

export async function POST(request: Request) {
  if (request.headers.get('origin') !== origin()) return new Response(null, { status: 403 });
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!allowRequest('actions:' + user.id, 20)) return new Response(null, { status: 429 });
  if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) {
    return new Response(null, { status: 415 });
  }
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  let size = 0;
  const decoder = new TextDecoder();
  let body = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 2048) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    body += decoder.decode(value, { stream: true });
  }
  const input = form.safeParse(Object.fromEntries(new URLSearchParams(body + decoder.decode())));
  if (!input.success) return new Response(null, { status: 400 });
  const data = input.data;
  const db = await getDb();
  const redirect = (path: string) => Response.redirect(new URL(path, origin()), 303);
  if (data.action === 'delete-account') {
    await db.user.deleteMany({ where: { id: user.id } });
    return redirect('/privacy?deleted=1');
  }
  if (data.action === 'scan') {
    const repo = await db.repo.findFirst({ where: { id: data.id, userId: user.id } });
    if (!repo || (hostedJobs && !allowedRepo(repo))) return new Response(null, { status: 404 });
    const id = await db.$transaction(async (tx) => {
      if (hostedJobs) {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
        await tx.scan.updateMany({ where: { repoId: repo.id, OR: expiredJobs() },
          data: { status: 'failed', interruptedAt: new Date(), finishedAt: new Date() } });
        const day = new Date();
        day.setUTCHours(0, 0, 0, 0);
        if (await tx.auditLog.count({ where: { actor: user.id, action: 'scan.queued', at: { gte: day } } }) >= 3) return null;
      }
      const scan = await tx.scan.create({ data: { repoId: repo.id } });
      await tx.auditLog.create({ data: { actor: user.id, action: 'scan.queued', target: scan.id } });
      return scan.id;
    });
    if (!id) return new Response('Daily scan limit reached (3 per UTC day).', { status: 429 });
    if (hostedJobs) {
      try { await dispatchJob('scan', id); }
      catch { await db.scan.updateMany({ where: { id, status: 'queued' }, data: { status: 'failed', finishedAt: new Date() } }); }
    }
    return redirect('/scans/' + id);
  }
  const finding = await db.finding.findFirst({ where: {
    id: data.id, scan: { status: 'verified', repo: { userId: user.id, canFix: hostedJobs ? undefined : true } },
    checkId: { in: ['PV-01', 'PV-02', 'PV-03', 'PV-04'] }, status: 'open',
  }, include: { scan: { include: { repo: true } } } });
  if (!finding || (hostedJobs && !allowedRepo(finding.scan.repo))) return new Response(null, { status: 404 });
  const scanPath = '/scans/' + finding.scanId;
  if (hostedJobs) {
    try {
      if (!await refreshFixAccess(finding.scan.repo, user.githubId)) {
        return new Response('GitHub write access is required to publish a fix.', { status: 403 });
      }
      const previous = await db.fixAttempt.findFirst({ where: {
        findingId: finding.id, publicationCommit: { not: null },
        OR: [{ status: 'running' }, { status: 'failed', interruptedAt: { not: null } }],
      }, orderBy: { createdAt: 'desc' } });
      if (previous && displayStatus(previous) === 'interrupted') {
        const outcome = await finishHostedFix(previous.id, user.id);
        if (outcome === 'forbidden') return new Response('GitHub write access is required to publish a fix.', { status: 403 });
        if (outcome === 'conflict') return new Response('The fix branch or scanned base changed. Run a fresh scan.', { status: 409 });
        if (outcome === 'pending') return new Response('Recovery is still pending. Try again after the prior publication window ends.', { status: 409 });
        if (outcome !== 'retry') return redirect(scanPath);
      }
    } catch {
      return new Response('GitHub access or publication could not be confirmed. Try again.', { status: 503 });
    }
  }
  const fixId = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Finding" WHERE id = ${finding.id} FOR UPDATE`;
    if (hostedJobs) await tx.fixAttempt.updateMany({ where: {
      findingId: finding.id, publicationCommit: null, OR: expiredJobs(),
    }, data: { status: 'failed', interruptedAt: new Date(), finishedAt: new Date() } });
    const existing = await tx.fixAttempt.findFirst({ where: { findingId: finding.id, OR: [
      { status: { in: ['queued', 'running', 'verified'] } },
      { status: 'failed', interruptedAt: { not: null }, publicationCommit: { not: null } },
    ] } });
    if (existing) return;
    const fix = await tx.fixAttempt.create({ data: { findingId: finding.id } });
    await tx.auditLog.create({ data: { actor: user.id, action: 'fix.queued', target: fix.id } });
    return fix.id;
  });
  if (hostedJobs && fixId) {
    try { await dispatchJob('fix', fixId); }
    catch { await db.fixAttempt.updateMany({ where: { id: fixId, status: 'queued' }, data: { status: 'failed', finishedAt: new Date() } }); }
  }
  return redirect(scanPath);
}

function expiredJobs(): { status: 'queued' | 'running'; createdAt?: { lte: Date }; startedAt?: { lte: Date } }[] {
  return [
    { status: 'queued', createdAt: { lte: new Date(Date.now() - claimMs) } },
    { status: 'running', startedAt: { lte: new Date(Date.now() - runMs) } },
  ];
}
