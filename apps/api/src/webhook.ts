import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { githubId } from './github.js';

const event = z.object({
  action: z.string(),
  installation: z.object({ id: githubId }),
  repositories_removed: z.array(z.object({ id: githubId })).optional(),
});
export function verifySignature(body: Buffer, signature: string | null, secret: string) {
  if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

export async function handleWebhook(
  request: Request,
  secret: string,
  disconnect: (installationId: string, repoIds?: string[]) => Promise<unknown>,
) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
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
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }
  }
  const body = Buffer.concat(chunks);
  if (!verifySignature(body, request.headers.get('x-hub-signature-256'), secret)) {
    return new Response(null, { status: 401 });
  }
  const name = request.headers.get('x-github-event');
  if (name !== 'installation' && name !== 'installation_repositories') {
    return new Response(null, { status: 204 });
  }
  try {
    const payload = event.parse(JSON.parse(body.toString('utf8')));
    if (name === 'installation' && ['deleted', 'suspend'].includes(payload.action)) {
      await disconnect(payload.installation.id);
    }
    if (name === 'installation_repositories' && payload.action === 'removed') {
      const removed = z.array(z.object({ id: githubId })).parse(payload.repositories_removed);
      await disconnect(payload.installation.id, removed.map(({ id }) => id));
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      return new Response(null, { status: 400 });
    }
    return new Response(null, { status: 503 });
  }
}
