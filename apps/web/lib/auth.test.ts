import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { handlers } from './auth';

vi.mock('@pravah/db', () => ({ getDb: vi.fn() }));

afterEach(() => vi.unstubAllEnvs());

function productionRequest(origin = 'http://internal.test') {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('AUTH_SECRET', 'a'.repeat(48));
  vi.stubEnv('GITHUB_CLIENT_ID', 'test-client');
  vi.stubEnv('GITHUB_CLIENT_SECRET', 'test-client-secret');
  vi.stubEnv('AUTH_TRUST_HOST', undefined);
  return new NextRequest(`${origin}/api/auth/providers`, {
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

it('accepts the production request host when AUTH_TRUST_HOST is enabled', async () => {
  const request = productionRequest('https://proxy.test');
  vi.stubEnv('AUTH_URL', undefined);
  vi.stubEnv('NEXTAUTH_URL', undefined);
  vi.stubEnv('AUTH_TRUST_HOST', 'true');

  const response = await handlers.GET(request);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    github: { callbackUrl: 'https://proxy.test/api/auth/callback/github' },
  });
});
