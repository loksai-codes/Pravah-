import { expect, it, vi } from 'vitest';

const { currentUser, lookup } = vi.hoisted(() => ({ currentUser: vi.fn(), lookup: vi.fn() }));
vi.mock('../../../lib/auth', () => ({ currentUser }));
vi.mock('@pravah/db', () => ({ getDb: async () => ({ repo: { findFirst: lookup } }) }));
import { POST } from './route';

const base = 'https://example.test';
function request(origin: string, payload: string) {
  return new Request(base + '/api/actions', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' }, body: payload,
  });
}
it('rejects cross-origin state changes before accessing the session', async () => {
  vi.stubEnv('AUTH_URL', base);
  expect((await POST(request('https://other.test', 'action=scan&id=repo'))).status).toBe(403);
  expect(currentUser).not.toHaveBeenCalled();
  vi.unstubAllEnvs();
});

it('rejects invalid IDs and scopes valid IDs to the signed-in owner', async () => {
  vi.stubEnv('AUTH_URL', base);
  currentUser.mockResolvedValue({ id: 'owner' });
  lookup.mockResolvedValue(null);
  expect((await POST(request(base, 'action=scan&id=../repo'))).status).toBe(400);
  expect((await POST(request(base, 'action=scan&id=repo'))).status).toBe(404);
  expect(lookup).toHaveBeenCalledWith({ where: { id: 'repo', userId: 'owner' } });
  vi.unstubAllEnvs();
});
