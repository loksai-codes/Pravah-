import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { githubId } from './github.js';

const event = z.object({
  action: z.string(),
  installation: z.object({ id: githubId }),
  repositories_removed: z.array(z.object({ id: githubId })).optional(),
});
// GitHub sends a GUID per delivery; a redelivery of the same event reuses it.
export const deliveryId = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);
export const deliveryRetentionMs = 7 * 24 * 60 * 60_000;

export interface Disconnect {
  installationId: string;
  repoIds?: string[];
}
export interface WebhookHandlers {
  /**
   * Record the delivery ID and apply the change atomically. Return 'duplicate'
   * when the ID was already recorded, so a replayed delivery changes nothing.
   */
  apply(delivery: { id: string; event: string }, change: Disconnect): Promise<'applied' | 'duplicate'>;
  /**
   * Rate limit by verification state. Unverified traffic has its own budget,
   * so unsolicited calls cannot use up the capacity of signed GitHub deliveries.
   */
  allow?(kind: 'unverified' | 'verified'): boolean;
}

export function verifySignature(body: Buffer, signature: string | null, secret: string) {
  if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

export async function handleWebhook(request: Request, secret: string, handlers: WebhookHandlers) {
  const allow = handlers.allow ?? (() => true);
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const signature = request.headers.get('x-hub-signature-256');
  // Requests that cannot be valid are rejected before the body is read.
  if (!signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) {
    return new Response(null, { status: allow('unverified') ? 401 : 429 });
  }
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1024 * 1024) {
        await reader.cancel();
        return new Response(null, { status: allow('unverified') ? 413 : 429 });
      }
      chunks.push(value);
    }
  }
  const body = Buffer.concat(chunks);
  if (!verifySignature(body, signature, secret)) {
    return new Response(null, { status: allow('unverified') ? 401 : 429 });
  }
  if (!allow('verified')) return new Response(null, { status: 429 });
  const name = request.headers.get('x-github-event');
  if (name !== 'installation' && name !== 'installation_repositories') {
    return new Response(null, { status: 204 });
  }
  const delivery = deliveryId.safeParse(request.headers.get('x-github-delivery'));
  if (!delivery.success) return new Response(null, { status: 400 });
  try {
    const payload = event.parse(JSON.parse(body.toString('utf8')));
    let change: Disconnect | undefined;
    if (name === 'installation' && ['deleted', 'suspend'].includes(payload.action)) {
      change = { installationId: payload.installation.id };
    }
    if (name === 'installation_repositories' && payload.action === 'removed') {
      const removed = z.array(z.object({ id: githubId })).parse(payload.repositories_removed);
      change = { installationId: payload.installation.id, repoIds: removed.map(({ id }) => id) };
    }
    if (change) await handlers.apply({ id: delivery.data, event: name + '.' + payload.action }, change);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      return new Response(null, { status: 400 });
    }
    // Nothing was recorded, so GitHub's redelivery can complete the change.
    return new Response(null, { status: 503 });
  }
}
