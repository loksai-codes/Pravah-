import { db } from '@pravah/db';

export function ownedScan(id: string, userId: string) {
  return db.scan.findFirst({
    where: { id, repo: { userId } },
    include: { repo: { select: { fullName: true, canFix: true } }, fields: true, edges: true,
      findings: { orderBy: { checkId: 'asc' }, include: { fixes: { orderBy: { createdAt: 'desc' }, take: 1 } } } },
  });
}
