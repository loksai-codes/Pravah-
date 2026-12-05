import { getDb } from '@pravah/db';
import { validBearer } from '@pravah/api';

export async function GET(request: Request) {
  if (!validBearer(request.headers.get('authorization'), process.env.PRAVAH_HEALTH_SECRET)) {
    return new Response(null, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    const db = await getDb();
    await db.$queryRaw`SELECT 1`;
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
