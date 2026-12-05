import { db } from '@pravah/db';
import { handleWebhook } from './webhook.js';

export { installationToken, installationRepositories, publishFix, githubId, sha } from './github.js';

export function githubWebhook(request: Request) {
  return handleWebhook(request, process.env.GITHUB_WEBHOOK_SECRET ?? '', (installationId, repoIds) =>
    db.repo.deleteMany({ where: { installationId, githubRepoId: repoIds && { in: repoIds } } }),
  );
}
