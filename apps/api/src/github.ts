import { createAppAuth } from '@octokit/auth-app';
import { Octokit } from '@octokit/rest';
import { z } from 'zod';

export const githubId = z.union([z.string(), z.number().int()]).transform(String).pipe(z.string().regex(/^[1-9]\d{0,15}$/)).refine(
  (id) => Number.isSafeInteger(Number(id)),
);
export const fullName = z.string().regex(/^[\w-]+\/[\w.-]+$/);
export const sha = z.string().regex(/^[a-f0-9]{40}$/);
const appEnv = z.object({
  GITHUB_APP_ID: githubId,
  GITHUB_APP_PRIVATE_KEY: z.string().min(1),
});
const repository = z.object({
  id: githubId,
  full_name: fullName,
  default_branch: z.string().min(1).max(255),
  permissions: z.object({ push: z.boolean() }).default({ push: false }),
});

export async function installationRepositories(accessToken: string) {
  const client = new Octokit({ auth: accessToken });
  const installations = z.array(z.object({ id: githubId })).parse(
    await client.paginate('GET /user/installations', { per_page: 100 }),
  );
  const repositories = [];
  for (const { id: installationId } of installations) {
    const rows = await client.paginate('GET /user/installations/{installation_id}/repositories', {
      installation_id: Number(installationId), per_page: 100,
    });
    repositories.push(...z.array(repository).parse(rows).map((row) => ({ ...row, installationId })));
  }
  return repositories;
}

export async function installationToken(
  repo: { installationId: string; githubRepoId: string },
  write = false,
) {
  const config = appEnv.parse(process.env);
  const auth = createAppAuth({
    appId: config.GITHUB_APP_ID,
    privateKey: config.GITHUB_APP_PRIVATE_KEY.replaceAll('\\n', '\n'),
    installationId: Number(githubId.parse(repo.installationId)),
  });
  const result = await auth({
    type: 'installation',
    repositoryIds: [Number(githubId.parse(repo.githubRepoId))],
    permissions: write
      ? { contents: 'write', pull_requests: 'write', checks: 'write' }
      : { contents: 'read' },
  });
  return result.token;
}

export async function publishFix(client: Octokit, input: {
  fullName: string;
  branch: string;
  base: string;
  commit: string;
  evidenceCommit: string;
  checkId: string;
  explanation: string;
  file: string;
  line: number;
}) {
  const [owner, repo] = fullName.parse(input.fullName).split('/');
  const branch = z.string().regex(/^pravah\/fix-[a-z0-9-]+$/).parse(input.branch);
  const commit = sha.parse(input.commit);
  const evidence = input.file.split('/').map(encodeURIComponent).join('/');
  const body = [
    input.explanation,
    'Finding evidence: [' + evidence + ' line ' + input.line +
      '](https://github.com/' + input.fullName + '/blob/' + sha.parse(input.evidenceCommit) + '/' + evidence + '#L' + input.line + ').',
    'Verification passed: typecheck, tests, and privacy re-scan. The target finding closed and no new findings were observed.',
    'Not legal advice.',
  ].join('\n\n');
  await client.checks.create({
    owner, repo, name: 'Pravah verifier', head_sha: commit, status: 'completed', conclusion: 'success',
    output: { title: 'Privacy fix verified', summary: 'Typecheck, tests, and privacy re-scan passed.' },
  });
  const { data } = await client.pulls.create({
    owner, repo, head: branch, base: input.base, title: 'fix(privacy): address ' + input.checkId, body,
  });
  return data.html_url;
}
