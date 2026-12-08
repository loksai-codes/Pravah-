import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { handlers } from './auth';

vi.mock('@pravah/db', () => ({ getDb: vi.fn() }));

afterEach(() => vi.unstubAllEnvs());

function productionRequest() {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('AUTH_SECRET', 'a'.repeat(48));
  vi.stubEnv('GITHUB_CLIENT_ID', 'test-client');
  vi.stubEnv('GITHUB_CLIENT_SECRET', 'test-client-secret');
  vi.stubEnv('AUTH_TRUST_HOST', undefined);
  return new NextRequest('http://internal.test/api/auth/providers', {
    headers: { 'x-forwarded-host': 'proxy.test', 'x-forwarded-proto': 'https' },
  });
}

it('uses the runtime AUTH_URL as the canonical OAuth origin behind a proxy', async () => {
  const request = productionRequest();
  vi.stubEnv('AUTH_URL', 'https://preview.test');

  const response = await handlers.GET(request);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    github: { callbackUrl: 'https://preview.test/api/auth/callback/github' },
  });
});

it.each([undefined, 'not a URL', 'http://preview.test', 'https://preview.test/wrong-path'])(
  'rejects an invalid production canonical origin (%s) even when proxy trust is enabled', async (url) => {
    const request = productionRequest();
    vi.stubEnv('AUTH_URL', url);
    vi.stubEnv('NEXTAUTH_URL', undefined);
    vi.stubEnv('AUTH_TRUST_HOST', 'true');

    await expect(handlers.GET(request)).rejects.toThrow('Set AUTH_URL to the canonical HTTPS origin');
  },
);
