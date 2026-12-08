import { afterEach, expect, it, vi } from 'vitest';
import { hostedDemo } from './hosted-demo-config';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('uses the checked-in ChaiCart allowlist and workflow destination on Amplify', async () => {
  vi.stubEnv('AMPLIFY_ENVIRONMENT_NAME', 'preview');
  vi.stubEnv('PRAVAH_DEMO_REPO', 'owner/other-repo');
  vi.stubEnv('PRAVAH_DEMO_REPO_ID', '123');
  vi.stubEnv('PRAVAH_WORKFLOW_REPO', 'owner/other-workflow');
  vi.stubEnv('PRAVAH_DISPATCH_TOKEN', 'test-token');
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);

  const { allowedRepo, dispatchJob, hostedJobs } = await import('./demo');
  expect(hostedJobs).toBe(true);
  expect(allowedRepo({ fullName: hostedDemo.repo.toUpperCase(), githubRepoId: hostedDemo.repoId })).toBe(true);
  expect(allowedRepo({ fullName: hostedDemo.repo, githubRepoId: '123' })).toBe(false);
  expect(allowedRepo({ fullName: 'owner/other-repo', githubRepoId: '123' })).toBe(false);
  await dispatchJob('scan', 'test-scan');
  expect(fetch).toHaveBeenCalledWith(`https://api.github.com/repos/${hostedDemo.workflowRepo}/actions/workflows/demo-worker.yml/dispatches`, expect.objectContaining({ method: 'POST' }));
});
