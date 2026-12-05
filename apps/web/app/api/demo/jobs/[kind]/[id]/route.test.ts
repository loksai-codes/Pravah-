import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { claimMs, demoToken } from '@pravah/api';

const { lookup, claim, mint } = vi.hoisted(() => ({ lookup: vi.fn(), claim: vi.fn(), mint: vi.fn() }));
vi.mock('@pravah/db', () => ({ getDb: async () => ({ scan: { findUnique: lookup, updateMany: claim } }) }));
vi.mock('@pravah/api', async (load) => ({ ...await load<typeof import('@pravah/api')>(), installationToken: mint }));
vi.mock('../../../../../../lib/demo', () => ({
  allowedRepo: (repo: { githubRepoId: string }) => repo.githubRepoId === '42', hostedJobs: true,
}));
import { POST } from './route';

const secret = 'z'.repeat(48);
const id = 'a'.repeat(24);
const params = { params: Promise.resolve({ kind: 'scan', id }) };
const request = (purpose: 'claim' | 'result' = 'claim') => new Request('https://example.test/job', {
  method: 'POST', headers: { Authorization: 'Bearer ' + demoToken(secret, purpose, 'scan', id) },
});
const repo = { githubRepoId: '42', fullName: 'demo/chaicart', defaultBranch: 'main' };
beforeEach(() => {
  vi.stubEnv('PRAVAH_WORKER_SECRET', secret);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ id: 42, private: false, archived: false })));
  mint.mockResolvedValue('scoped-token');
  claim.mockResolvedValue({ count: 1 });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

it('rejects tokens scoped to the result endpoint', async () => {
  expect((await POST(request('result'), params)).status).toBe(401);
  expect(lookup).not.toHaveBeenCalled();
});

it('rejects expired, previously claimed, and out-of-allowlist jobs', async () => {
  lookup.mockResolvedValueOnce({ repo, status: 'queued', createdAt: new Date(Date.now() - claimMs - 500) });
  expect((await POST(request(), params)).status).toBe(409);
  lookup.mockResolvedValueOnce({ repo, status: 'running', createdAt: new Date() });
  expect((await POST(request(), params)).status).toBe(409);
  lookup.mockResolvedValueOnce({ repo: { ...repo, githubRepoId: '7' }, status: 'queued', createdAt: new Date() });
  expect((await POST(request(), params)).status).toBe(404);
  expect(mint).not.toHaveBeenCalled();
});

it('only returns credentials to the atomic claim winner', async () => {
  lookup.mockResolvedValue({ repo, status: 'queued', createdAt: new Date() });
  claim.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  const responses = await Promise.all([POST(request(), params), POST(request(), params)]);
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  const winner = responses.find(({ status }) => status === 200);
  expect(await winner?.json()).toMatchObject({ repo: 'demo/chaicart', token: 'scoped-token' });
});
