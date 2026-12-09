import { githubWebhook } from '@pravah/api';
import { allowRequest } from '../../../../lib/security';

// Unverified and signed traffic have separate budgets, so unsolicited calls cannot
// delay a genuine revocation. Replays of a signed delivery are deduplicated by ID.
export function POST(request: Request) {
  return githubWebhook(request, (kind) => allowRequest('github-webhook:' + kind, kind === 'verified' ? 600 : 300));
}
