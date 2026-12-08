import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runMs } from '@pravah/api';
import { finishHostedFix, refreshFixAccess } from './hosted-fixes';

const mocks = vi.hoisted(() => ({
  access: vi.fn(), read: vi.fn(), mint: vi.fn(), publish: vi.fn(), lookup: vi.fn(), lock: vi.fn(),
  audit: vi.fn(), update: vi.fn(), updateMany: vi.fn(), updateRepo: vi.fn(),
}));
vi.mock('@pravah/api', async (load) => ({ ...await load<typeof import('@pravah/api')>(),
  canWritePublicRepo: mocks.access, githubRead: mocks.read, installationToken: mocks.mint, publishHostedFix: mocks.publish,
}));
vi.mock('./demo', async (load) => ({ ...await load<typeof import('./demo')>(), allowedRepo: () => true }));
vi.mock('@pravah/db', () => ({ getDb: async () => ({ $transaction: async (operation: (db: unknown) => unknown) => operation({
  $queryRaw: mocks.lock, fixAttempt: { findUnique: mocks.lookup, update: mocks.update, updateMany: mocks.updateMany },
  repo: { updateMany: mocks.updateRepo }, auditLog: { create: mocks.audit },
}) }) }));

const repo = { id: 'repo', userId: 'owner', user: { githubId: '7' }, githubRepoId: '42', installationId: '5',
  fullName: 'demo/chaicart', defaultBranch: 'main', canFix: true };
const commit = 'a'.repeat(40);
const prUrl = 'https://github.com/demo/chaicart/pull/1';
const fix = { id: 'job', status: 'interrupted', startedAt: new Date(Date.now() - runMs - 1000),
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
});
afterEach(() => vi.resetAllMocks());

it('cancels outstanding fixes when live GitHub write access has been revoked', async () => {
  mocks.access.mockResolvedValue(false);
  mocks.updateMany.mockResolvedValue({ count: 2 });
  expect(await refreshFixAccess(repo, '7')).toBe(false);
  expect(mocks.updateRepo).toHaveBeenCalledWith(expect.objectContaining({ data: { canFix: false } }));
  expect(mocks.updateMany).toHaveBeenCalledWith({
    where: { finding: { scan: { repoId: repo.id } }, status: { in: ['queued', 'running'] } },
    data: { status: 'interrupted', finishedAt: expect.any(Date) },
  });
});

it('recovers a pushed fix using the stored publication identity and makes result retries a no-op', async () => {
  expect(await finishHostedFix(fix.id, 'owner')).toBe('verified');
  expect(mocks.publish).toHaveBeenCalledWith('publish-scope', expect.objectContaining({
    publicationId: fix.id, branch: fix.branch, commit, base: 'main',
  }));
  expect(mocks.update).toHaveBeenCalledWith({ where: { id: fix.id }, data: {
    status: 'verified', verified: true, prUrl, finishedAt: expect.any(Date),
  } });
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
  expect(mocks.update).toHaveBeenCalledWith({ where: { id: fix.id }, data: { status: 'failed', finishedAt: expect.any(Date) } });
  expect(mocks.publish).not.toHaveBeenCalled();
});

it('refuses to publish if the recorded branch now points to another commit', async () => {
  mocks.read.mockResolvedValue({ object: { sha: 'c'.repeat(40) } });
  expect(await finishHostedFix(fix.id, 'owner')).toBe('conflict');
  expect(mocks.publish).not.toHaveBeenCalled();
});
