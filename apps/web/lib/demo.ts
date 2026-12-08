import { z } from 'zod';
import { claimMs, runMs } from '@pravah/api';
import { hostedDemo } from './hosted-demo-config';

const amplifyHosted = Boolean(process.env.AMPLIFY_ENVIRONMENT_NAME || process.env.AMPLIFY_BACKEND_BRANCH_ARN);
export const hostedJobs = amplifyHosted || process.env.PRAVAH_JOB_MODE === 'github';

export function allowedRepo(repo: { fullName: string; githubRepoId: string }) {
  if (amplifyHosted) {
    return repo.fullName.toLowerCase() === hostedDemo.repo && repo.githubRepoId === hostedDemo.repoId;
  }
  const name = z.string().regex(/^[\w-]+\/[\w.-]+$/).safeParse(process.env.PRAVAH_DEMO_REPO);
  const id = z.string().regex(/^[1-9]\d{0,15}$/).safeParse(process.env.PRAVAH_DEMO_REPO_ID);
  return name.success && id.success && repo.fullName.toLowerCase() === name.data.toLowerCase() && repo.githubRepoId === id.data;
}

export function displayStatus(job: { status: string; createdAt: Date; startedAt: Date | null; interruptedAt?: Date | null }) {
  if (job.interruptedAt) return 'interrupted';
  if (!hostedJobs) return job.status;
  const expiration = job.status === 'queued' ? job.createdAt.getTime() + claimMs :
    job.status === 'running' && job.startedAt ? job.startedAt.getTime() + runMs : Infinity;
  return Date.now() >= expiration ? 'interrupted' : job.status;
}

export async function dispatchJob(kind: 'scan' | 'fix', id: string) {
  const workflowRepo = amplifyHosted ? hostedDemo.workflowRepo :
    z.string().regex(/^[\w-]+\/[\w.-]+$/).parse(process.env.PRAVAH_WORKFLOW_REPO);
  const token = z.string().min(1).parse(process.env.PRAVAH_DISPATCH_TOKEN);
  const response = await fetch('https://api.github.com/repos/' + workflowRepo + '/actions/workflows/demo-worker.yml/dispatches', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main', inputs: { kind, id, protocol: '2',
      environment: process.env.AMPLIFY_ENVIRONMENT_NAME === 'production' ? 'production' : 'preview',
    } }),
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('GitHub rejected the job dispatch.');
}
