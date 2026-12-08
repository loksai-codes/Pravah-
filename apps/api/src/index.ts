import { getDb } from '@pravah/db';
import { handleWebhook } from './webhook.js';
export * from './demo.js';

export { installationToken, installationGrant, installationRepositories, publishFix, githubId, sha,
  canWritePublicRepo, githubRead, publishHostedFix, FixPublicationConflict } from './github.js';

export function githubWebhook(request: Request) {
  return handleWebhook(request, process.env.GITHUB_WEBHOOK_SECRET ?? '', async (installationId, repoIds) =>
    (await getDb()).repo.deleteMany({ where: { installationId, githubRepoId: repoIds && { in: repoIds } } }),
  );
}
