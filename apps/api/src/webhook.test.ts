import { createHmac } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { handleWebhook, type WebhookHandlers } from './webhook.js';

const secret = 'unit-test-signature-secret';
const body = JSON.stringify({ action: 'removed', installation: { id: 42 }, repositories_removed: [{ id: 5 }] });
const signature = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const delivery = '72d3162e-cc78-11e3-81ab-4c9367dc0958';
const request = (signature: string, payload = body, id: string | null = delivery) => new Request('https://example.test/webhook', {
  method: 'POST', body: payload, headers: {
    'x-github-event': 'installation_repositories', 'x-hub-signature-256': signature,
    ...(id ? { 'x-github-delivery': id } : {}),
  },
});

// An in-memory ledger with the same contract as the database-backed one.
function ledger() {
  const seen = new Set<string>();
  const changes: unknown[] = [];
  const apply = vi.fn<WebhookHandlers['apply']>(async ({ id }, change) => {
    if (seen.has(id)) return 'duplicate';
    seen.add(id);
    changes.push(change);
    return 'applied';
  });
  return { apply, changes };
}

it('disconnects only the signed repository IDs under the delivery ID', async () => {
  const { apply, changes } = ledger();
  expect((await handleWebhook(request(signature), secret, { apply })).status).toBe(204);
  expect(apply).toHaveBeenCalledWith({ id: delivery, event: 'installation_repositories.removed' },
    { installationId: '42', repoIds: ['5'] });
  expect(changes).toHaveLength(1);
});

it('applies a redelivered or replayed delivery once', async () => {
  const { apply, changes } = ledger();
  for (let attempt = 0; attempt < 3; attempt++)
    expect((await handleWebhook(request(signature), secret, { apply })).status).toBe(204);
  expect(apply).toHaveBeenCalledTimes(3);
  expect(changes).toHaveLength(1);
});

it('rejects a signed change without a valid delivery ID', async () => {
  const { apply } = ledger();
  expect((await handleWebhook(request(signature, body, null), secret, { apply })).status).toBe(400);
  expect((await handleWebhook(request(signature, body, '../x'), secret, { apply })).status).toBe(400);
  expect(apply).not.toHaveBeenCalled();
});

it('returns 503 without recording when the change fails, so GitHub can redeliver', async () => {
  const apply = vi.fn<WebhookHandlers['apply']>().mockRejectedValueOnce(new Error('database unavailable'))
    .mockResolvedValueOnce('applied');
  expect((await handleWebhook(request(signature), secret, { apply })).status).toBe(503);
  expect((await handleWebhook(request(signature), secret, { apply })).status).toBe(204);
});

it('rejects tampered bytes and malformed signatures before disconnecting', async () => {
  const { apply } = ledger();
  expect((await handleWebhook(request(signature, body + ' '), secret, { apply })).status).toBe(401);
  expect((await handleWebhook(request('sha256=abc'), secret, { apply })).status).toBe(401);
  expect(apply).not.toHaveBeenCalled();
});

it('keeps signed deliveries flowing when unverified traffic exhausts its own limit', async () => {
  const { apply, changes } = ledger();
  const budgets = { unverified: 2, verified: 100 };
  const allow = (kind: 'unverified' | 'verified') => budgets[kind]-- > 0;
  const statuses = [];
  for (let attempt = 0; attempt < 5; attempt++)
    statuses.push((await handleWebhook(request('sha256=' + '0'.repeat(64)), secret, { apply, allow })).status);
  expect(statuses).toEqual([401, 401, 429, 429, 429]);
  expect((await handleWebhook(request('not-a-signature'), secret, { apply, allow })).status).toBe(429);
  expect((await handleWebhook(request(signature), secret, { apply, allow })).status).toBe(204);
  expect(changes).toHaveLength(1);
});
