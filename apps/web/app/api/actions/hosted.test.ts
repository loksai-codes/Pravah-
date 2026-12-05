import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  repo: vi.fn(), transaction: vi.fn(), lock: vi.fn(), count: vi.fn(), createScan: vi.fn(), dispatch: vi.fn(),
}));
vi.mock('../../../lib/auth', () => ({ currentUser: async () => ({ id: 'owner' }) }));
vi.mock('../../../lib/demo', () => ({
  hostedJobs: true, allowedRepo: () => true, dispatchJob: mocks.dispatch,
}));
vi.mock('@pravah/db', () => ({
  getDb: async () => ({ repo: { findFirst: mocks.repo }, $transaction: mocks.transaction }),
}));
import { POST } from './route';

const base = 'https://example.test';
const request = () => new Request(base + '/api/actions', {
  method: 'POST', headers: { Origin: base, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'action=scan&id=repo',
});

beforeEach(() => {
  vi.stubEnv('AUTH_URL', base);
  mocks.repo.mockResolvedValue({ id: 'repo' });
  mocks.transaction.mockImplementation(async (callback) => callback({
    $queryRaw: mocks.lock, auditLog: { count: mocks.count }, scan: { create: mocks.createScan },
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

it('checks the daily quota while holding the user lock and dispatches nothing at the cap', async () => {
  mocks.count.mockResolvedValue(3);
  expect((await POST(request())).status).toBe(429);
  expect(mocks.lock).toHaveBeenCalledTimes(1);
  expect(mocks.count).toHaveBeenCalledWith({ where: {
    actor: 'owner', action: 'scan.queued', at: { gte: expect.any(Date) },
  } });
  expect(mocks.lock.mock.invocationCallOrder[0]).toBeLessThan(mocks.count.mock.invocationCallOrder[0]);
  expect(mocks.createScan).not.toHaveBeenCalled();
  expect(mocks.dispatch).not.toHaveBeenCalled();
});
