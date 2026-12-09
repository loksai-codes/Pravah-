import { getDb } from '@pravah/db';
import { deliveryRetentionMs, handleWebhook, type WebhookHandlers } from './webhook.js';
export * from './demo.js';

export { installationToken, installationGrant, installationRepositories, publishFix, githubId, sha,
  canWritePublicRepo, githubRead, publishHostedFix, FixPublicationConflict } from './github.js';

export function githubWebhook(request: Request, allow?: WebhookHandlers['allow']) {
  return handleWebhook(request, process.env.GITHUB_WEBHOOK_SECRET ?? '', {
    allow,
    async apply(delivery, { installationId, repoIds }) {
      const db = await getDb();
      return db.$transaction(async (tx) => {
        // The delivery ID and the change commit together: a replay is a no-op and a failure leaves no record.
        const recorded = await tx.webhookDelivery.createMany({
          data: [{ id: delivery.id, event: delivery.event }], skipDuplicates: true,
        });
        if (!recorded.count) return 'duplicate' as const;
        await tx.repo.deleteMany({ where: { installationId, githubRepoId: repoIds && { in: repoIds } } });
        await tx.webhookDelivery.deleteMany({ where: { receivedAt: { lt: new Date(Date.now() - deliveryRetentionMs) } } });
        return 'applied' as const;
      });
    },
  });
}
