import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import Home from './page';

it('renders the dashboard landing page', () => {
  expect(renderToStaticMarkup(<Home />)).toContain('Privacy engineering dashboard');
});
