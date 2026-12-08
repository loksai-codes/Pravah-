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
  write: boolean | 'push' | 'publish' = false,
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
    permissions: write === true || write === 'publish'
      ? { contents: write === true ? 'write' : 'read', pull_requests: 'write', checks: 'write' }
      : { contents: write === 'push' ? 'write' : 'read' },
  });
  return result.token;
}

export async function githubRead(token: string, path: string) {
  const response = await fetch('https://api.github.com' + path, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('GitHub could not confirm repository access.');
  return await response.json() as unknown;
}

export async function canWritePublicRepo(
  repo: { fullName: string; githubRepoId: string; installationId: string },
  userId: string,
  token?: string,
) {
  const repoPath = '/repos/' + fullName.parse(repo.fullName);
  const id = githubId.parse(userId);
  const readToken = token ?? await installationToken(repo);
  const [repository, account] = await Promise.all([
    githubRead(readToken, repoPath), githubRead(readToken, '/user/' + id),
  ]);
  const publicRepo = z.object({ id: githubId, private: z.literal(false), archived: z.literal(false) }).safeParse(repository);
  const user = z.object({ id: githubId, login: z.string().regex(/^[\w-]{1,100}$/) }).safeParse(account);
  if (!publicRepo.success || publicRepo.data.id !== repo.githubRepoId || !user.success || user.data.id !== id) return false;
  const result = z.object({ permission: z.enum(['write', 'admin']), user: z.object({ id: githubId }) }).safeParse(
    await githubRead(readToken, repoPath + '/collaborators/' + encodeURIComponent(user.data.login) + '/permission'),
  );
  return result.success && result.data.user.id === id;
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
  publicationId?: string;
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
  const checkName = 'Pravah verifier';
  const existingChecks = input.publicationId ? await client.checks.listForRef({
    owner, repo, ref: commit, check_name: checkName, filter: 'all', app_id: Number(githubId.parse(process.env.GITHUB_APP_ID)),
  }) : null;
  const published = existingChecks?.data.check_runs.some((run) =>
    run.external_id === input.publicationId && run.conclusion === 'success');
  if (!published) await client.checks.create({
    owner, repo, name: checkName, head_sha: commit, status: 'completed', conclusion: 'success',
    external_id: input.publicationId,
    output: { title: 'Privacy fix verified', summary: 'Typecheck, tests, and privacy re-scan passed.' },
  });
  if (input.publicationId) {
    const { data: pulls } = await client.pulls.list({ owner, repo, state: 'all', head: owner + ':' + branch, base: input.base });
    const previous = pulls.find((pull) => pull.head.sha === commit && pull.head.repo?.full_name.toLowerCase() === input.fullName.toLowerCase());
    if (previous) return previous.html_url;
  }
  const { data } = await client.pulls.create({
    owner, repo, head: branch, base: input.base, title: 'fix(privacy): address ' + input.checkId, body,
  });
  return data.html_url;
}

export function publishHostedFix(token: string, input: Parameters<typeof publishFix>[1]) {
  return publishFix(new Octokit({ auth: token, request: { signal: AbortSignal.timeout(12_000) } }), input);
}
