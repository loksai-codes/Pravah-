import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { claimMs, demoToken } from '@pravah/api';

const { lookup, claim, mint, grant, fix, access, reserve, audit } = vi.hoisted(() => ({
  lookup: vi.fn(), claim: vi.fn(), mint: vi.fn(), grant: vi.fn(), fix: vi.fn(), access: vi.fn(), reserve: vi.fn(), audit: vi.fn(),
}));
vi.mock('@pravah/db', () => ({ getDb: async () => ({ scan: { findUnique: lookup, updateMany: claim },
  $transaction: async (operation: (db: unknown) => unknown) => operation({ fixAttempt: { updateMany: reserve }, auditLog: { create: audit } }),
}) }));
vi.mock('../../../../../../lib/hosted-fixes', () => ({ hostedFix: fix, refreshFixAccess: access }));
vi.mock('@pravah/api', async (load) => ({ ...await load<typeof import('@pravah/api')>(), installationToken: mint, installationGrant: grant }));
vi.mock('../../../../../../lib/demo', () => ({
  allowedRepo: (repo: { githubRepoId: string }) => repo.githubRepoId === '42', hostedJobs: true,
}));
import { PATCH, POST, PUT } from './route';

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

it.each([['claim', 'POST', POST], ['result', 'PUT', PUT]] as const)(
  'rejects legacy %s tickets before accessing jobs', async (purpose, method, handler) => {
    const oldTicket = createHmac('sha256', secret).update([purpose, 'scan', id].join(':')).digest('hex');
    expect(oldTicket).not.toBe(demoToken(secret, purpose, 'scan', id));
    const legacyRequest = new Request('https://example.test/job', { method, headers: { Authorization: 'Bearer ' + oldTicket } });
    expect((await handler(legacyRequest, params)).status).toBe(401);
    expect(lookup).not.toHaveBeenCalled();
  },
);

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

const fixParams = { params: Promise.resolve({ kind: 'fix', id }) };
const commit = 'a'.repeat(40);
const fixRepo = { ...repo, user: { githubId: '7' }, userId: 'owner', canFix: true };
function authorizePublication(purpose: 'claim' | 'publish' = 'publish') {
  return new Request('https://example.test/job', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + demoToken(secret, purpose, 'fix', id) },
    body: JSON.stringify({ commit, base: 'main', baseCommit: 'b'.repeat(40), engine: 'deterministic', model: null, effort: null }),
  });
}

it('requires a separate publication ticket and live write permission before minting push credentials', async () => {
  fix.mockResolvedValue({ status: 'running', startedAt: new Date(), finding: { scan: { repo: fixRepo, commitSha: 'b'.repeat(40) } } });
  access.mockResolvedValue(false);
  expect((await PATCH(authorizePublication('claim'), fixParams)).status).toBe(401);
  expect((await PATCH(authorizePublication(), fixParams)).status).toBe(403);
  expect(access).toHaveBeenCalledWith(fixRepo, '7');
  expect(reserve).not.toHaveBeenCalled();
  expect(grant).not.toHaveBeenCalled();
});

it('records the branch, verified commit and base before granting scoped push access', async () => {
  fix.mockResolvedValue({ status: 'running', startedAt: new Date(), finding: { scan: { repo: fixRepo, commitSha: 'b'.repeat(40) } } });
  access.mockResolvedValue(true);
  const expiresAt = new Date(Date.now() + 60_000);
  grant.mockResolvedValue({ token: 'push-token', expiresAt });
  reserve.mockResolvedValue({ count: 1 });
  const response = await PATCH(authorizePublication(), fixParams);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ branch: 'pravah/fix-' + id, token: 'push-token' });
  expect(reserve).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
    branch: 'pravah/fix-' + id, publicationCommit: commit, publicationBase: 'main', pushGrantExpiresAt: expiresAt,
  }) }));
  expect(grant).toHaveBeenCalledWith(fixRepo, 'push');
  reserve.mockResolvedValue({ count: 0 });
  const rejected = await PATCH(authorizePublication(), fixParams);
  expect(rejected.status).toBe(409);
  expect(await rejected.text()).toBe('');
});
