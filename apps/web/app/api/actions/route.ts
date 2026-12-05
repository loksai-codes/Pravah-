import { db } from '@pravah/db';
import { z } from 'zod';
import { currentUser } from '../../../lib/auth';
import { allowRequest, origin, recordId } from '../../../lib/security';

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
  const redirect = (path: string) => Response.redirect(new URL(path, origin()), 303);
  if (data.action === 'delete-account') {
    await db.user.deleteMany({ where: { id: user.id } });
    return redirect('/privacy?deleted=1');
  }
  if (data.action === 'scan') {
    const repo = await db.repo.findFirst({ where: { id: data.id, userId: user.id } });
    if (!repo) return new Response(null, { status: 404 });
    const id = await db.$transaction(async (tx) => {
      const scan = await tx.scan.create({ data: { repoId: repo.id } });
      await tx.auditLog.create({ data: { actor: user.id, action: 'scan.queued', target: scan.id } });
      return scan.id;
    });
    return redirect('/scans/' + id);
  }
  const finding = await db.finding.findFirst({ where: {
    id: data.id, scan: { status: 'verified', repo: { userId: user.id, canFix: true } },
    checkId: { in: ['PV-01', 'PV-02', 'PV-03', 'PV-04'] }, status: 'open',
  } });
  if (!finding) return new Response(null, { status: 404 });
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Finding" WHERE id = ${finding.id} FOR UPDATE`;
    const existing = await tx.fixAttempt.findFirst({ where: {
      findingId: finding.id, status: { in: ['queued', 'running', 'verified'] },
    } });
    if (existing) return;
    const fix = await tx.fixAttempt.create({ data: { findingId: finding.id } });
    await tx.auditLog.create({ data: { actor: user.id, action: 'fix.queued', target: fix.id } });
  });
  return redirect('/scans/' + finding.scanId);
}
