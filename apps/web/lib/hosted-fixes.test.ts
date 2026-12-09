import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runMs } from '@pravah/api';
import { finishHostedFix, refreshFixAccess } from './hosted-fixes';

const mocks = vi.hoisted(() => ({
  access: vi.fn(), read: vi.fn(), mint: vi.fn(), publish: vi.fn(), lookup: vi.fn(),
  audit: vi.fn(), updateMany: vi.fn(), updateRepo: vi.fn(), count: vi.fn(),
}));
vi.mock('@pravah/api', async (load) => ({ ...await load<typeof import('@pravah/api')>(),
  canWritePublicRepo: mocks.access, githubRead: mocks.read, installationToken: mocks.mint, publishHostedFix: mocks.publish,
}));
vi.mock('./demo', async (load) => ({ ...await load<typeof import('./demo')>(), allowedRepo: () => true }));
vi.mock('@pravah/db', () => {
  const db = { fixAttempt: { findUnique: mocks.lookup, updateMany: mocks.updateMany, count: mocks.count },
    repo: { updateMany: mocks.updateRepo }, auditLog: { create: mocks.audit } };
  return { getDb: async () => ({ ...db, $transaction: async (operation: (db: unknown) => unknown) => operation(db) }) };
});

const repo = { id: 'repo', userId: 'owner', user: { githubId: '7' }, githubRepoId: '42', installationId: '5',
  fullName: 'demo/chaicart', defaultBranch: 'main', canFix: true };
const commit = 'a'.repeat(40);
const prUrl = 'https://github.com/demo/chaicart/pull/1';
const fix = { id: 'job', status: 'failed', publicationGeneration: 0, interruptedAt: new Date(), startedAt: new Date(Date.now() - runMs - 1000),
  pushGrantExpiresAt: new Date(Date.now() - 70_000),
  branch: 'pravah/fix-job', publicationCommit: commit, publicationBase: 'main', finding: {
    checkId: 'PV-01', file: 'example.ts', line: 2, explanation: 'Redact email.', scan: { repo, commitSha: 'b'.repeat(40) },
  },
};

beforeEach(() => {
  mocks.lookup.mockResolvedValue(fix);
  mocks.access.mockResolvedValue(true);
  mocks.read.mockResolvedValue({ object: { sha: commit } });
  mocks.publish.mockResolvedValue(prUrl);
  mocks.mint.mockResolvedValueOnce('read-scope').mockResolvedValueOnce('publish-scope');
  mocks.updateMany.mockResolvedValue({ count: 1 });
  mocks.count.mockResolvedValue(1);
});
afterEach(() => vi.resetAllMocks());

it('cancels outstanding fixes when live GitHub write access has been revoked', async () => {
  mocks.access.mockResolvedValue(false);
  mocks.updateMany.mockResolvedValue({ count: 2 });
  expect(await refreshFixAccess(repo, '7')).toBe(false);
  expect(mocks.updateRepo).toHaveBeenCalledWith(expect.objectContaining({ data: { canFix: false } }));
  expect(mocks.updateMany).toHaveBeenCalledWith({
    where: { finding: { scan: { repoId: repo.id } }, OR: [
      { status: { in: ['queued', 'running'] } }, { publicationLeaseUntil: { gt: expect.any(Date) } },
    ] },
    data: { status: 'failed', finishedAt: expect.any(Date), interruptedAt: expect.any(Date), publicationGeneration: { increment: 1 } },
  });
});

it('preserves concurrent cancellation even if a GitHub result has already arrived', async () => {
  mocks.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  expect(await finishHostedFix(fix.id, 'owner')).toBe('pending');
  expect(mocks.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
    where: expect.objectContaining({ publicationGeneration: fix.publicationGeneration }),
  }));
  expect(mocks.audit).not.toHaveBeenCalled();
});

it('recovers a pushed fix using the stored publication identity and makes result retries a no-op', async () => {
  expect(await finishHostedFix(fix.id, 'owner')).toBe('verified');
  expect(mocks.publish).toHaveBeenCalledWith('publish-scope', expect.objectContaining({
    publicationId: fix.id, branch: fix.branch, commit, base: 'main',
  }), expect.any(Function), expect.any(AbortSignal));
  expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
    status: 'verified', verified: true, prUrl,
  }) }));
  mocks.lookup.mockResolvedValue({ ...fix, status: 'verified', prUrl });
  expect(await finishHostedFix(fix.id)).toBe('verified');
  expect(mocks.publish).toHaveBeenCalledTimes(1);
});

it('does not request publication credentials if the user lost write access', async () => {
  mocks.access.mockResolvedValue(false);
  expect(await finishHostedFix(fix.id, 'owner')).toBe('forbidden');
  expect(mocks.mint).toHaveBeenCalledTimes(1);
  expect(mocks.publish).not.toHaveBeenCalled();
});

it('allows a new attempt after an expired reservation with no branch', async () => {
  mocks.read.mockResolvedValue(null);
  expect(await finishHostedFix(fix.id, 'owner')).toBe('retry');
  expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'failed', interruptedAt: null }) }));
  expect(mocks.publish).not.toHaveBeenCalled();
});

it('refuses an expired worker result and waits for the push grant before allowing a replacement', async () => {
  mocks.lookup.mockResolvedValueOnce({ ...fix, status: 'running', interruptedAt: null });
  expect(await finishHostedFix(fix.id)).toBe('pending');
  expect(mocks.mint).not.toHaveBeenCalled();
  mocks.lookup.mockResolvedValueOnce({ ...fix, pushGrantExpiresAt: new Date(Date.now() + 1000) });
  mocks.read.mockResolvedValue(null);
  expect(await finishHostedFix(fix.id, 'owner')).toBe('pending');
  expect(mocks.audit).not.toHaveBeenCalled();
});

it('does not publish while another callback holds the durable lease', async () => {
  mocks.updateMany.mockResolvedValueOnce({ count: 0 });
  expect(await finishHostedFix(fix.id, 'owner')).toBe('pending');
  expect(mocks.mint).not.toHaveBeenCalled();
});

it('stops a new PR if GitHub write access changed or the scanned base advanced', async () => {
  const callBeforePull = async (_token: string, _input: unknown, beforeWrite: (kind: 'pull') => Promise<void>) => {
    await beforeWrite('pull');
    return prUrl;
  };
  mocks.publish.mockImplementation(callBeforePull);
  mocks.read.mockResolvedValueOnce({ object: { sha: commit } }).mockResolvedValueOnce({ object: { sha: 'b'.repeat(40) } });
  mocks.access.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  expect(await finishHostedFix(fix.id, 'owner')).toBe('forbidden');
  expect(await finishHostedFix(fix.id, 'owner')).toBe('conflict');
});

it('refuses to publish if the recorded branch now points to another commit', async () => {
  mocks.read.mockResolvedValue({ object: { sha: 'c'.repeat(40) } });
  expect(await finishHostedFix(fix.id, 'owner')).toBe('conflict');
  expect(mocks.publish).not.toHaveBeenCalled();
});

it.each([
  ['without a behaviour record', {}, 'Independent behaviour tests did not run for this fix.'],
  ['after failed behaviour tests', { reviewReason: 'Erasure changed another user\u2019s records.' }, 'Erasure changed another user\u2019s records.'],
])('publishes an erasure fix %s as a draft for human review and does not mark it verified', async (_case, stored, reason) => {
  mocks.lookup.mockResolvedValue({ ...fix, ...stored, behaviourVerified: false, finding: { ...fix.finding, checkId: 'PV-02' } });
  expect(await finishHostedFix(fix.id, 'owner')).toBe('verified');
  expect(mocks.publish).toHaveBeenCalledWith('publish-scope', expect.objectContaining({ review: reason }),
    expect.any(Function), expect.any(AbortSignal));
  expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
    status: 'verified', verified: false, prUrl,
  }) }));
});

it('marks an erasure fix verified only after its independent behaviour tests passed', async () => {
  mocks.lookup.mockResolvedValue({ ...fix, reviewReason: null, behaviourVerified: true, finding: { ...fix.finding, checkId: 'PV-02' } });
  expect(await finishHostedFix(fix.id, 'owner')).toBe('verified');
  expect(mocks.publish).toHaveBeenCalledWith('publish-scope', expect.objectContaining({ review: undefined }),
    expect.any(Function), expect.any(AbortSignal));
  expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ verified: true }) }));
});
