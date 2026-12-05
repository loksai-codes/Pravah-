import { afterEach, expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@pravah/db', () => ({ getDb: async () => ({ $queryRaw: query }) }));
import { GET } from './route';

const secret = 'y'.repeat(48);
const request = (token?: string) => new Request('https://example.test/api/health/db', {
  headers: token ? { Authorization: 'Bearer ' + token } : {},
});

afterEach(() => { vi.unstubAllEnvs(); query.mockReset(); });

it('keeps unauthorized requests away from Postgres', async () => {
  vi.stubEnv('PRAVAH_HEALTH_SECRET', secret);
  expect((await GET(request())).status).toBe(401);
  expect((await GET(request('x'.repeat(48)))).status).toBe(401);
  expect(query).not.toHaveBeenCalled();
});

it('runs one trivial query and disables caching', async () => {
  vi.stubEnv('PRAVAH_HEALTH_SECRET', secret);
  const result = await GET(request(secret));
  expect(result.status).toBe(204);
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(query).toHaveBeenCalledTimes(1);
  query.mockRejectedValueOnce(new Error('unavailable'));
  expect((await GET(request(secret))).status).toBe(503);
});
