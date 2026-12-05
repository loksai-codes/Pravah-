import { githubWebhook } from '@pravah/api';
import { allowRequest } from '../../../../lib/security';

export function POST(request: Request) {
  return allowRequest('github-webhook', 600)
    ? githubWebhook(request) : new Response(null, { status: 429 });
}
