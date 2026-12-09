import { getDb } from '@pravah/db';
import { maxStoredEdges, maxStoredFields } from '@pravah/api';

export async function ownedScan(id: string, userId: string) {
  const db = await getDb();
  return db.scan.findFirst({
    where: { id, repo: { userId } },
    include: { repo: { select: { fullName: true, canFix: true } },
      fields: { take: maxStoredFields },
      edges: { take: maxStoredEdges + 1, orderBy: [{ risky: 'desc' }, { id: 'asc' }] },
      findings: { orderBy: { checkId: 'asc' }, include: { fixes: { orderBy: { createdAt: 'desc' }, take: 1 } } } },
  });
}
