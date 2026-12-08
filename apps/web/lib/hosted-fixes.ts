import { canWritePublicRepo, githubRead, installationToken, publishHostedFix, runMs, sha } from '@pravah/api';
import { getDb, type Prisma, type Repo } from '@pravah/db';
import { z } from 'zod';
import { allowedRepo, displayStatus } from './demo';

export function hostedFix(db: Prisma.TransactionClient, id: string) {
  return db.fixAttempt.findUnique({ where: { id }, include: {
    finding: { include: { scan: { include: { repo: { include: { user: { select: { githubId: true } } } } } } } },
  } });
}

export async function refreshFixAccess(repo: Repo, githubId: string) {
  const allowed = await canWritePublicRepo(repo, githubId);
  if (allowed && repo.canFix) return true;
  const db = await getDb();
  await db.$transaction(async (tx) => {
    await tx.repo.updateMany({ where: { id: repo.id, userId: repo.userId }, data: { canFix: allowed } });
    if (allowed) return;
    const cancelled = await tx.fixAttempt.updateMany({
      where: { finding: { scan: { repoId: repo.id } }, status: { in: ['queued', 'running'] } },
      data: { status: 'interrupted', finishedAt: new Date() },
    });
    if (cancelled.count) await tx.auditLog.create({ data: { actor: repo.userId, target: repo.id, action: 'fix.access-revoked' } });
  });
  return allowed;
}

const ref = z.object({ object: z.object({ sha }) });

export async function finishHostedFix(id: string, recoveryOwner?: string) {
  const db = await getDb();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "FixAttempt" WHERE id = ${id} FOR UPDATE`;
    const fix = await hostedFix(tx, id);
    if (!fix) return 'missing';
    const { finding, branch, publicationCommit: commit, publicationBase: base } = fix;
    const { repo, commitSha } = finding.scan;
    if (!allowedRepo(repo) || (recoveryOwner && repo.userId !== recoveryOwner)) return 'missing';
    if (fix.status === 'verified' && fix.prUrl) return 'verified';
    if (!branch || !commit || !base || !commitSha || !['running', 'interrupted'].includes(fix.status)) return 'missing';
    if (recoveryOwner && displayStatus(fix) !== 'interrupted') return 'pending';

    const readToken = await installationToken(repo);
    if (!await canWritePublicRepo(repo, repo.user.githubId, readToken)) {
      await tx.fixAttempt.update({ where: { id }, data: { status: 'interrupted', finishedAt: new Date() } });
      await tx.auditLog.create({ data: { actor: repo.userId, target: id, action: 'fix.access-revoked' } });
      return 'forbidden';
    }
    const head = await githubRead(readToken, '/repos/' + repo.fullName + '/git/ref/heads/' + branch);
    if (head === null) {
      if (!recoveryOwner || !fix.startedAt || Date.now() - fix.startedAt.getTime() < runMs) return 'pending';
      await tx.fixAttempt.update({ where: { id }, data: { status: 'failed', finishedAt: new Date() } });
      await tx.auditLog.create({ data: { actor: repo.userId, target: id, action: 'fix.interrupted-before-push' } });
      return 'retry';
    }
    if (ref.parse(head).object.sha !== commit) return 'conflict';

    const prUrl = await publishHostedFix(await installationToken(repo, 'publish'), {
      fullName: repo.fullName, branch, base, commit, evidenceCommit: commitSha, publicationId: id,
      checkId: finding.checkId, explanation: finding.explanation, file: finding.file, line: finding.line,
    });
    await tx.fixAttempt.update({ where: { id }, data: { status: 'verified', verified: true, prUrl, finishedAt: new Date() } });
    await tx.auditLog.create({ data: { actor: repo.userId, target: id, action: 'fix.verified' } });
    return 'verified';
  }, { timeout: 25_000 });
}
