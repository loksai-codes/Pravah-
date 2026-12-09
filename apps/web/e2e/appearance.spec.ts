import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const screenshots = resolve(process.cwd(), '../../docs/screenshots');

async function inspect(page: Page, name: string, variant: string) {
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const result = await new AxeBuilder({ page }).withTags([
    'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa',
  ]).analyze();
  expect(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }))).toEqual([]);
  if (process.env.PRAVAH_SCREENSHOTS === '1') {
    await mkdir(screenshots, { recursive: true });
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    await page.screenshot({ path: resolve(screenshots, name + '-' + variant + '.png'), fullPage: true, animations: 'disabled' });
  }
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const size of ['desktop', 'mobile'] as const) {
    const variant = colorScheme + '-' + size;
    test.describe(variant, () => {
      test.use({
        colorScheme,
        reducedMotion: 'reduce',
        viewport: size === 'desktop' ? { width: 1440, height: 980 } : { width: 360, height: 800 },
      });
      test('public and signed-in pages meet axe accessibility checks', async ({ page }) => {
        test.setTimeout(150_000);
        await page.goto('/');
        await inspect(page, 'landing', variant);
        await page.getByRole('link', { name: 'Sign in with GitHub', exact: true }).click();
        await page.locator('input[name=password]').fill(process.env.PRAVAH_E2E_PASSWORD ?? '');
        await page.getByRole('button', { name: /sign in/i }).click();
        await expect(page.getByRole('heading', { name: 'Repositories' })).toBeVisible();
        await inspect(page, 'repositories', variant);
        await page.getByRole('link', { name: 'View latest scan' }).click();
        await expect(page.getByLabel('Data-flow map')).toBeVisible({ timeout: 30_000 });
        await inspect(page, 'scan', variant);
        await page.goto('/privacy');
        await inspect(page, 'privacy', variant);
        await page.goto('/github/finish');
        await inspect(page, 'connect', variant);
        await page.goto('/page-that-does-not-exist');
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        await inspect(page, 'not-found', variant);
      });
    });
  }
}

test('theme toggle responds to keyboard and persists during navigation', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Switch to dark mode' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: 'Pravah privacy' }).click();
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
