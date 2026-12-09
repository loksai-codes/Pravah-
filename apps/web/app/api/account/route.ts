import { getDb } from '@pravah/db';
import { currentUser } from '../../../lib/auth';
import { allowRequest } from '../../../lib/security';
import { describeCoverage } from '../../../lib/coverage';

export async function GET() {
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!allowRequest('export:' + user.id, 10)) return new Response(null, { status: 429 });
  const account = await (await getDb()).user.findUnique({ where: { id: user.id }, include: {
    audits: true,
    repos: { include: { scans: { include: { fields: true, edges: true, findings: { include: { fixes: true } } } } } },
  } });
  const exported = account && { ...account, repos: account.repos.map((repo) => ({
    ...repo, scans: repo.scans.map((scan) => ({ ...scan, coverage: describeCoverage(scan.coverage) })),
  })) };
  return Response.json(exported, { headers: {
    'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="pravah-account.json"',
  } });
}
