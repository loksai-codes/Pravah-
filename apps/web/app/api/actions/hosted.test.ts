import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  repo: vi.fn(), finding: vi.fn(), transaction: vi.fn(), lock: vi.fn(), count: vi.fn(), createScan: vi.fn(), dispatch: vi.fn(),
  refreshFixAccess: vi.fn(),
}));
vi.mock('../../../lib/auth', () => ({ currentUser: async () => ({ id: 'owner', githubId: '7' }) }));
vi.mock('../../../lib/demo', () => ({
  hostedJobs: true, allowedRepo: () => true, dispatchJob: mocks.dispatch,
}));
vi.mock('@pravah/db', () => ({
  getDb: async () => ({ repo: { findFirst: mocks.repo }, finding: { findFirst: mocks.finding }, $transaction: mocks.transaction }),
}));
vi.mock('../../../lib/hosted-fixes', () => ({ refreshFixAccess: mocks.refreshFixAccess }));
import { POST } from './route';

const base = 'https://example.test';
const request = (body = 'action=scan&id=repo') => new Request(base + '/api/actions', {
  method: 'POST', headers: { Origin: base, 'Content-Type': 'application/x-www-form-urlencoded' }, body,
});

beforeEach(() => {
  vi.stubEnv('AUTH_URL', base);
  mocks.repo.mockResolvedValue({ id: 'repo' });
  mocks.transaction.mockImplementation(async (callback) => callback({
    $queryRaw: mocks.lock, auditLog: { count: mocks.count }, scan: { create: mocks.createScan, updateMany: vi.fn() },
  }));
});

it('refuses enqueue when the cached GitHub write permission was revoked', async () => {
  const repo = { id: 'repo', canFix: true };
  mocks.finding.mockResolvedValue({ scan: { repo } });
  mocks.refreshFixAccess.mockResolvedValue(false);
  expect((await POST(request('action=fix&id=finding'))).status).toBe(403);
  expect(mocks.refreshFixAccess).toHaveBeenCalledWith(repo, '7');
  expect(mocks.transaction).not.toHaveBeenCalled();
  expect(mocks.dispatch).not.toHaveBeenCalled();
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it('checks the daily quota while holding the user lock and dispatches nothing at the cap', async () => {
  mocks.count.mockResolvedValue(3);
  const response = await POST(request());
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe(base + '/repos?notice=scan-quota');
  expect(mocks.lock).toHaveBeenCalledTimes(1);
  expect(mocks.count).toHaveBeenCalledWith({ where: {
    actor: 'owner', action: 'scan.queued', at: { gte: expect.any(Date) },
  } });
  expect(mocks.lock.mock.invocationCallOrder[0]).toBeLessThan(mocks.count.mock.invocationCallOrder[0]);
  expect(mocks.createScan).not.toHaveBeenCalled();
  expect(mocks.dispatch).not.toHaveBeenCalled();
});
