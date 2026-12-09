import { expect, test } from '@playwright/test';
import { getLocalDb } from '@pravah/db';
import { readFile } from 'node:fs/promises';

test('signs in, views the seeded scan, and queues a verified-fix job', async ({ page }) => {
  const db = getLocalDb();
  await db.fixAttempt.deleteMany({ where: { findingId: 'demo-finding' } });
  try {
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in with GitHub', exact: true }).click();
    await page.locator('input[name=password]').fill(process.env.PRAVAH_E2E_PASSWORD ?? '');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByRole('heading', { name: 'Repositories' })).toBeVisible();
    await page.getByRole('link', { name: 'View latest scan' }).click();
    await expect(page.getByText('75%')).toBeVisible();
    await expect(page.getByText('Not a compliance certificate.')).toBeVisible();
    await expect(page.getByLabel('Data-flow map')).toBeVisible();
    await page.getByRole('button', { name: 'Show full map' }).click();
    await expect(page.getByRole('button', { name: 'Show finding trace' })).toBeVisible();
    await expect(page.getByText('app/checkout.ts:14')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download JSON' }).click();
    const report = await download;
    expect(report.suggestedFilename()).toBe('pravah-report.json');
    expect(await readFile(await report.path(), 'utf8')).toContain('Not a compliance certificate.');
    await page.getByRole('button', { name: 'Fix', exact: true }).click();
    await expect(page.getByText('Fix queued')).toBeVisible();
    const fix = await db.fixAttempt.findFirstOrThrow({ where: { findingId: 'demo-finding' } });
    await db.fixAttempt.update({ where: { id: fix.id }, data: {
      status: 'verified', verified: true, engine: 'deterministic', prUrl: 'https://github.com/pravah-demo/chaicart/pull/1',
    } });
    await expect(page.getByRole('link', { name: 'View PR' })).toHaveAttribute('href', /\/pull\/1$/, { timeout: 25_000 });
    await expect(page.getByText('(deterministic)')).toBeVisible();
    expect(await db.auditLog.count({ where: { action: 'fix.queued', target: fix.id } })).toBe(1);
    await db.fixAttempt.update({ where: { id: fix.id }, data: {
      verified: false, reviewReason: 'Erasure changed another user’s records.',
    } });
    await page.reload();
    await expect(page.getByText('Fix needs human review')).toBeVisible();
    await expect(page.getByText(/Erasure changed another user’s records\./)).toBeVisible();
    await expect(page.getByText('Fix verified')).toHaveCount(0);
    await db.fixAttempt.update({ where: { id: fix.id }, data: {
      status: 'failed', verified: false, prUrl: null, failureCode: 'stale-base',
    } });
    await page.reload();
    await expect(page.getByText(/run a fresh scan from repositories/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fix', exact: true })).toHaveCount(0);
  } finally {
    const fixes = await db.fixAttempt.findMany({ where: { findingId: 'demo-finding' }, select: { id: true } });
    await db.auditLog.deleteMany({ where: { target: { in: fixes.map(({ id }) => id) } } });
    await db.fixAttempt.deleteMany({ where: { findingId: 'demo-finding' } });
    await db.$disconnect();
  }
});
