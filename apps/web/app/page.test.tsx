import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import Home from './page';

vi.mock('../lib/auth', () => ({ mockAuth: false, signIn: vi.fn() }));

it('renders the dashboard landing page', () => {
  expect(renderToStaticMarkup(<Home />)).toContain('See where your users’ data flows');
});
