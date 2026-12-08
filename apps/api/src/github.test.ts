import { Octokit } from '@octokit/rest';
import { afterEach, expect, it, vi } from 'vitest';
import { canWritePublicRepo, publishFix } from './github.js';

const input = {
  fullName: 'test/repo', branch: 'pravah/fix-01', base: 'main', commit: 'a'.repeat(40),
  evidenceCommit: 'b'.repeat(40), checkId: 'PV-01', explanation: 'Redact email.',
  file: 'app/checkout.ts', line: 14,
};
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('posts the baseline evidence and the verifier check with Octokit', async () => {
  const client = new Octokit();
  const pulls = vi.spyOn(client.pulls, 'create').mockImplementation(async () => {
    return { data: { html_url: 'https://github.com/test/repo/pull/1' } } as Awaited<ReturnType<typeof client.pulls.create>>;
  });
  const checks = vi.spyOn(client.checks, 'create').mockResolvedValue({} as Awaited<ReturnType<typeof client.checks.create>>);
  expect(await publishFix(client, input)).toBe('https://github.com/test/repo/pull/1');
  expect(pulls).toHaveBeenCalledWith(expect.objectContaining({
    head: input.branch, body: expect.stringContaining(input.evidenceCommit + '/app/checkout.ts#L14'),
  }));
  expect(checks).toHaveBeenCalledWith(expect.objectContaining({ head_sha: input.commit, conclusion: 'success' }));
});

it('rejects a non-fix head before publishing', async () => {
  const client = new Octokit();
  const pulls = vi.spyOn(client.pulls, 'create');
  await expect(publishFix(client, { ...input, branch: 'main' })).rejects.toThrow();
  expect(pulls).not.toHaveBeenCalled();
});

it.each([['write', 7, true], ['read', 7, false], ['admin', 8, false]])(
  'checks current GitHub permission %s for account %d', async (permission, id, allowed) => {
    const repo = { fullName: 'test/repo', githubRepoId: '42', installationId: '1' };
    const fetch = vi.fn(async (url: string) => Response.json(
      url.endsWith('/user/7') ? { id: 7, login: 'current-login' }
        : url.endsWith('/permission') ? { user: { id }, permission }
          : { id: 42, archived: false, private: false },
    ));
    vi.stubGlobal('fetch', fetch);
    expect(await canWritePublicRepo(repo, '7', 'test-token')).toBe(allowed);
    expect(fetch).toHaveBeenCalledWith('https://api.github.com/repos/test/repo/collaborators/current-login/permission',
      expect.objectContaining({ redirect: 'error' }));
  },
);

it('reuses the matching verifier check and PR after an interrupted result', async () => {
  vi.stubEnv('GITHUB_APP_ID', '42');
  const client = new Octokit();
  const publicationId = 'job-id';
  const prUrl = 'https://github.com/test/repo/pull/1';
  vi.spyOn(client.checks, 'listForRef').mockResolvedValue({ data: {
    check_runs: [{ external_id: publicationId, conclusion: 'success' }],
  } } as Awaited<ReturnType<typeof client.checks.listForRef>>);
  vi.spyOn(client.pulls, 'list').mockResolvedValue({ data: [{ html_url: prUrl, base: { sha: input.evidenceCommit, ref: input.base }, head: {
    sha: input.commit, ref: input.branch, repo: { full_name: input.fullName },
  } }] } as Awaited<ReturnType<typeof client.pulls.list>>);
  const check = vi.spyOn(client.checks, 'create');
  const pull = vi.spyOn(client.pulls, 'create');
  expect(await publishFix(client, { ...input, publicationId })).toBe(prUrl);
  expect(check).not.toHaveBeenCalled();
  expect(pull).not.toHaveBeenCalled();
});

it.each(['head', 'base'] as const)('leaves a draft without a verifier claim if its %s commit changed', async (changed) => {
  vi.stubEnv('GITHUB_APP_ID', '42');
  const client = new Octokit();
  const check = vi.spyOn(client.checks, 'create');
  vi.spyOn(client.pulls, 'list').mockResolvedValue({ data: [] } as unknown as Awaited<ReturnType<typeof client.pulls.list>>);
  const prUrl = 'https://github.com/test/repo/pull/1';
  const create = vi.spyOn(client.pulls, 'create').mockResolvedValue({ data: { html_url: prUrl, head: {
    sha: changed === 'head' ? 'c'.repeat(40) : input.commit, ref: input.branch, repo: { full_name: input.fullName },
  }, base: { sha: changed === 'base' ? 'c'.repeat(40) : input.evidenceCommit, ref: input.base } } } as Awaited<ReturnType<typeof client.pulls.create>>);
  const beforeWrite = vi.fn(async () => {});
  await expect(publishFix(client, { ...input, publicationId: 'job-id' }, beforeWrite)).rejects.toMatchObject({ prUrl });
  expect(beforeWrite.mock.calls).toEqual([['pull']]);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ draft: true, body: expect.not.stringContaining('Verification passed') }));
  expect(check).not.toHaveBeenCalled();
});
