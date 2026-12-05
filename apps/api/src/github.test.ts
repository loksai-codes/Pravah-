import { Octokit } from '@octokit/rest';
import { expect, it, vi } from 'vitest';
import { publishFix } from './github.js';

const input = {
  fullName: 'test/repo', branch: 'pravah/fix-01', base: 'main', commit: 'a'.repeat(40),
  evidenceCommit: 'b'.repeat(40), checkId: 'PV-01', explanation: 'Redact email.',
  file: 'app/checkout.ts', line: 14,
};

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
