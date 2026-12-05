import { getDb } from '@pravah/db';

export async function ownedScan(id: string, userId: string) {
  const db = await getDb();
  return db.scan.findFirst({
    where: { id, repo: { userId } },
    include: { repo: { select: { fullName: true, canFix: true } }, fields: true, edges: true,
      findings: { orderBy: { checkId: 'asc' }, include: { fixes: { orderBy: { createdAt: 'desc' }, take: 1 } } } },
  });
}
