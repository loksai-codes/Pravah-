import { join } from 'node:path';
import { Octokit } from '@octokit/rest';
import { demoJobId, demoToken, jobKind, jobResult, maxResultBytes, publishFix, scanResult, sha } from '@pravah/api';
import { fixCheckSchema, fixRepo } from '@pravah/fixer';
import { z } from 'zod';
import { git, scanResultFor, withClone } from './index.js';

const target = z.object({ commit: sha, checkId: fixCheckSchema, file: z.string().max(500),
  line: z.number().int().positive(), explanation: z.string().max(500) });
const claim = z.object({ repo: z.string().regex(/^[\w-]+\/[\w.-]+$/), base: z.string().min(1).max(255),
  token: z.string().min(1), target: target.nullable() });

async function run() {
  const id = demoJobId.parse(process.env.PRAVAH_JOB_ID);
  const kind = jobKind.parse(process.env.PRAVAH_JOB_KIND);
  const secret = z.string().min(32).parse(process.env.PRAVAH_WORKER_SECRET);
  const origin = new URL(z.string().url().parse(process.env.PRAVAH_SITE_URL));
  if (origin.protocol !== 'https:') throw new Error('The worker requires HTTPS.');
  const url = new URL('/api/demo/jobs/' + kind + '/' + id, origin);
  const request = (method: 'POST' | 'PUT', body?: string) => fetch(url, {
    method, body, redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: { Authorization: 'Bearer ' + demoToken(secret, method === 'POST' ? 'claim' : 'result', kind, id),
      'Content-Type': 'application/json' },
  });
  const response = await request('POST');
  if (!response.ok) throw new Error('The job claim was rejected.');
  let body = '{"status":"failed"}';
  try {
    const input = claim.parse(await response.json());
    if (input.repo.toLowerCase() !== process.env.PRAVAH_DEMO_REPO?.toLowerCase()) throw new Error('Unexpected demo repository.');
    const repo = { fullName: input.repo, defaultBranch: input.base };
    const result = await withClone(repo, input.token, async (path) => {
      if (kind === 'scan') return { status: 'scan', report: scanResult.parse(await scanResultFor(path)) };
      const commitSha = sha.parse(await git(path, ['rev-parse', 'HEAD']));
      const finding = target.parse(input.target);
      if (commitSha !== finding.commit) throw new Error('Run a fresh scan.');
      await git(path, ['remote', 'remove', 'origin']);
      const fix = await fixRepo(path, {
        check: finding.checkId, logPath: join(path, '.git', 'pravah-attempt.jsonl'),
        env: { ...process.env, PRAVAH_FIX_TIMEOUT_MS: '420000', PRAVAH_FIX_TOKEN_BUDGET: '120000' },
      });
      if (!fix.verified || !fix.branch || !fix.commit) throw new Error('Fix verification failed.');
      const branch = fix.branch + '-' + id;
      if (!/^pravah\/fix-[a-z0-9-]+$/.test(branch)) throw new Error('Invalid fix branch.');
      const remote = 'https://github.com/' + input.repo + '.git';
      const head = await git(path, ['ls-remote', '--exit-code', '--refs', '--', remote, 'refs/heads/' + input.base], input.token);
      if (head.split('\t')[0] !== commitSha) throw new Error('Run a fresh scan.');
      const commit = sha.parse(fix.commit);
      await git(path, ['push', '--porcelain', '--', remote, commit + ':refs/heads/' + branch], input.token);
      const prUrl = await publishFix(new Octokit({ auth: input.token }), {
        fullName: input.repo, branch, base: input.base, commit, evidenceCommit: commitSha,
        checkId: finding.checkId, explanation: finding.explanation, file: finding.file, line: finding.line,
      });
      return { status: 'fix', branch, prUrl, model: fix.model, engine: fix.engine, effort: fix.effort };
    });
    const encoded = JSON.stringify(jobResult.parse(result));
    if (Buffer.byteLength(encoded) <= maxResultBytes) body = encoded;
  } catch {
    // Target output, credentials and source are kept out of workflow logs.
  }
  const completion = await request('PUT', body);
  if (!completion.ok || body === '{"status":"failed"}') throw new Error('The demo job did not finish successfully.');
}

run().catch(() => {
  console.error('The demo job failed. Inspect its status in Pravah.');
  process.exitCode = 1;
});
