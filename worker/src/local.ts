import { setTimeout } from 'node:timers/promises';
import { getLocalDb } from '@pravah/db';
import { localRunner } from './index.js';

const db = getLocalDb();
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { stopping = true; });

try {
  while (!stopping) {
    const scan = await db.scan.findFirst({ where: { status: 'queued' }, orderBy: { createdAt: 'asc' }, include: { repo: true } });
    const fix = await db.fixAttempt.findFirst({ where: { status: 'queued' }, orderBy: { createdAt: 'asc' } });
    const claim = { status: 'running', startedAt: new Date() } as const;
    if (fix && (!scan || fix.createdAt < scan.createdAt)) {
      const result = await db.fixAttempt.updateMany({ where: { id: fix.id, status: 'queued' }, data: claim });
      if (result.count) await localRunner.runFix({ id: fix.findingId }, fix.id);
    } else if (scan) {
      const result = await db.scan.updateMany({ where: { id: scan.id, status: 'queued' }, data: claim });
      if (result.count) await localRunner.runScan(scan.repo, scan.id);
    } else {
      await setTimeout(750);
    }
  }
} finally {
  await db.$disconnect();
}
