import { behaviourNotRun, canWritePublicRepo, fixReviewReason, FixPublicationConflict, githubRead, installationToken, publishHostedFix, runMs, sha } from '@pravah/api';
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
      where: { finding: { scan: { repoId: repo.id } }, OR: [
        { status: { in: ['queued', 'running'] } }, { publicationLeaseUntil: { gt: new Date() } },
      ] },
      data: { status: 'failed', interruptedAt: new Date(), finishedAt: new Date(), publicationGeneration: { increment: 1 } },
    });
    if (cancelled.count) await tx.auditLog.create({ data: { actor: repo.userId, target: repo.id, action: 'fix.access-revoked' } });
  });
  return allowed;
}

const ref = z.object({ object: z.object({ sha }) });
class FixAccessRevoked extends Error {}

export async function finishHostedFix(id: string, recoveryOwner?: string) {
  const db = await getDb();
  const fix = await hostedFix(db, id);
  if (!fix) return 'missing';
  const { finding, branch, publicationCommit: commit, publicationBase: base } = fix;
  // Fail closed: an erasure, export or consent fix without a passed behaviour record is published for human review.
  const reviewReason = fixReviewReason(finding.checkId, null) === null || fix.behaviourVerified ? null :
    fix.reviewReason ?? behaviourNotRun;
  const { repo, commitSha } = finding.scan;
  if (!allowedRepo(repo) || (recoveryOwner && repo.userId !== recoveryOwner)) return 'missing';
  if (fix.status === 'verified' && fix.prUrl) return 'verified';
  if (!branch || !commit || !base || !commitSha || !fix.startedAt) return 'missing';
  if (recoveryOwner ? displayStatus(fix) !== 'interrupted' : fix.status !== 'running') return 'pending';

  const now = Date.now();
  const remaining = recoveryOwner ? 20_000 : fix.startedAt.getTime() + runMs - now;
  if (remaining <= 0) return 'pending';
  const leaseUntil = new Date(now + 45_000);
  const generation = fix.publicationGeneration;
  const where = { id, publicationLeaseUntil: leaseUntil, publicationGeneration: generation };
  const leased = await db.fixAttempt.updateMany({ where: { id, status: fix.status,
    publicationGeneration: generation,
    OR: [{ publicationLeaseUntil: null }, { publicationLeaseUntil: { lte: new Date(now) } }],
  }, data: { publicationLeaseUntil: leaseUntil } });
  if (!leased.count) return 'pending';

  // All GitHub calls stop before the durable lease expires. A retry waits for reconciliation after an ambiguous response.
  const budget = Math.min(remaining, 20_000) - (Date.now() - now);
  if (budget <= 0) return 'pending';
  const signal = AbortSignal.timeout(budget);
  const record = (data: Prisma.FixAttemptUpdateManyMutationInput, action: string) => db.$transaction(async (tx) => {
    const updated = await tx.fixAttempt.updateMany({ where, data: { ...data, publicationLeaseUntil: null } });
    if (updated.count) await tx.auditLog.create({ data: { actor: repo.userId, target: id, action } });
    return updated.count;
  });

  try {
    const readToken = await installationToken(repo, false, signal);
    const checkAccess = async () => {
      if (!await canWritePublicRepo(repo, repo.user.githubId, readToken, signal)) throw new FixAccessRevoked();
      if (!await db.fixAttempt.count({ where })) throw new FixAccessRevoked();
      signal.throwIfAborted();
    };
    await checkAccess();
    const repoRef = '/repos/' + repo.fullName + '/git/ref/heads/';
    const head = await githubRead(readToken, repoRef + branch, signal);
    if (head === null) {
      if (!recoveryOwner || !fix.pushGrantExpiresAt || Date.now() < fix.pushGrantExpiresAt.getTime() + 60_000) {
        await db.fixAttempt.updateMany({ where, data: { publicationLeaseUntil: null } });
        return 'pending';
      }
      return await record({ status: 'failed', finishedAt: new Date(), interruptedAt: null }, 'fix.interrupted-before-push') ? 'retry' : 'pending';
    }
    if (ref.parse(head).object.sha !== commit) throw new FixPublicationConflict('The reserved branch moved.');

    const prUrl = await publishHostedFix(await installationToken(repo, 'publish', signal), {
      fullName: repo.fullName, branch, base, commit, evidenceCommit: commitSha, publicationId: id,
      checkId: finding.checkId, explanation: finding.explanation, file: finding.file, line: finding.line,
      review: reviewReason ?? undefined,
    }, async (kind) => {
      if (kind === 'pull') {
        const current = ref.safeParse(await githubRead(readToken, repoRef + base.split('/').map(encodeURIComponent).join('/'), signal));
        if (!current.success || current.data.object.sha !== commitSha) throw new FixPublicationConflict('The scanned base moved.');
      }
      await checkAccess();
    }, signal);
    return await record({ status: 'verified', verified: reviewReason === null, prUrl, finishedAt: new Date(), interruptedAt: null }, 'fix.verified') ? 'verified' : 'pending';
  } catch (error) {
    if (!(error instanceof FixAccessRevoked || error instanceof FixPublicationConflict)) throw error;
    await record({ status: 'failed', finishedAt: new Date(), interruptedAt: new Date(),
      prUrl: error instanceof FixPublicationConflict ? error.prUrl : undefined },
      error instanceof FixAccessRevoked ? 'fix.access-revoked' : 'fix.publication-conflict');
    return error instanceof FixAccessRevoked ? 'forbidden' : 'conflict';
  }
}
