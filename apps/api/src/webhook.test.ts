import { createHmac } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { handleWebhook } from './webhook.js';

const secret = 'unit-test-signature-secret';
const body = JSON.stringify({ action: 'removed', installation: { id: 42 }, repositories_removed: [{ id: 5 }] });
const signature = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const request = (signature: string, payload = body) => new Request('https://example.test/webhook', {
  method: 'POST', headers: { 'x-github-event': 'installation_repositories', 'x-hub-signature-256': signature }, body: payload,
});

it('disconnects only the signed repository IDs', async () => {
  const disconnect = vi.fn();
  expect((await handleWebhook(request(signature), secret, disconnect)).status).toBe(204);
  expect(disconnect).toHaveBeenCalledWith('42', ['5']);
});

it('rejects tampered bytes and malformed signatures before disconnecting', async () => {
  const disconnect = vi.fn();
  expect((await handleWebhook(request(signature, body + ' '), secret, disconnect)).status).toBe(401);
  expect((await handleWebhook(request('sha256=abc'), secret, disconnect)).status).toBe(401);
  expect(disconnect).not.toHaveBeenCalled();
});
