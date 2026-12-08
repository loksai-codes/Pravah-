import { getDb } from '@pravah/db';
import { handleWebhook } from './webhook.js';
export * from './demo.js';

export { installationToken, installationRepositories, publishFix, githubId, sha, canWritePublicRepo, githubRead, publishHostedFix } from './github.js';

export function githubWebhook(request: Request) {
  return handleWebhook(request, process.env.GITHUB_WEBHOOK_SECRET ?? '', async (installationId, repoIds) =>
    (await getDb()).repo.deleteMany({ where: { installationId, githubRepoId: repoIds && { in: repoIds } } }),
  );
}
