import { expect, it } from 'vitest';
import { GET } from './route';

it('returns an uncached, empty liveness response without credentials', async () => {
  const response = GET();
  expect(response.status).toBe(204);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.text()).toBe('');
});
