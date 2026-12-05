import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();
try {
  await db.$transaction(async (tx) => {
    const user = await tx.user.upsert({ where: { githubId: '1001' }, update: {},
      create: { githubId: '1001' } });
    await tx.repo.deleteMany({ where: { id: 'demo-repo', userId: user.id } });
    const repo = await tx.repo.create({ data: {
      id: 'demo-repo', userId: user.id, installationId: '9001', githubRepoId: '9002',
      fullName: 'pravah-demo/chaicart', defaultBranch: 'main', canFix: true,
    } });
    await tx.scan.create({ data: {
      id: 'demo-scan', repoId: repo.id, status: 'verified', score: 0.75,
      commitSha: 'a'.repeat(40), startedAt: new Date(), finishedAt: new Date(),
      graphNodes: [
        { id: 'source', kind: 'source', label: 'POST /checkout' },
        { id: 'store', kind: 'store', label: 'Order.email' },
        { id: 'sink', kind: 'sink', label: 'logger.info' },
      ],
      fields: { create: { model: 'Order', field: 'email', category: 'contact', confidence: 1 } },
      edges: { create: [
        { fromNode: 'source', toNode: 'store', kind: 'store', field: 'email' },
        { fromNode: 'store', toNode: 'sink', kind: 'sink', field: 'email', risky: true, file: 'app/checkout.ts', line: 14 },
      ] },
      findings: { create: {
        id: 'demo-finding', checkId: 'PV-01', severity: 'high', file: 'app/checkout.ts',
        line: 14, explanation: 'The checkout logger records an email address.',
        evidence: [{ file: 'app/checkout.ts', line: 14 }],
      } },
    } });
  });
} finally {
  await db.$disconnect();
}
