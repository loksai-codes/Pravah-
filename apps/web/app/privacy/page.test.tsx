import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import Privacy from './page';

const { currentUser } = vi.hoisted(() => ({ currentUser: vi.fn(async () => null) }));
vi.mock('../../lib/auth', () => ({ currentUser }));
afterEach(() => { vi.unstubAllEnvs(); currentUser.mockClear(); });

it('publishes processing locations, retention and a fallback contact to signed-out readers', async () => {
  vi.stubEnv('PRAVAH_PRIVACY_EMAIL', undefined);
  const notice = renderToStaticMarkup(await Privacy({ searchParams: Promise.resolve({}) }));
  expect(notice).toContain('Sydney, Australia');
  expect(notice).toContain('runners outside India');
  expect(notice).toContain('Preview environments with AI fixes enabled');
  expect(notice).toContain('no automatic expiry');
  expect(notice).toContain('published maintainer contact');
});

it('links to the configured privacy contact', async () => {
  vi.stubEnv('PRAVAH_PRIVACY_EMAIL', 'privacy@example.test');
  currentUser.mockRejectedValueOnce(new Error('Unavailable'));
  const notice = renderToStaticMarkup(await Privacy({ searchParams: Promise.resolve({}) }));
  expect(notice).toContain('href="mailto:privacy@example.test"');
});
