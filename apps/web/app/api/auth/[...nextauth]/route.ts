import { handlers } from '../../../../lib/auth';
import { allowRequest } from '../../../../lib/security';

export const GET: typeof handlers.GET = async (request) => allowRequest('auth-get', 240)
  ? handlers.GET(request) : new Response(null, { status: 429 });
export const POST: typeof handlers.POST = async (request) => allowRequest('auth-post', 120)
  ? handlers.POST(request) : new Response(null, { status: 429 });
