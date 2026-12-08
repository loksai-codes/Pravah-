import { join } from 'node:path';
import { demoJobId, demoToken, jobKind, jobResult, maxResultBytes, publication, scanResult, sha } from '@pravah/api';
import { fixCheckSchema, fixRepo } from '@pravah/fixer';
import { z } from 'zod';
import { git, scanResultFor, withClone } from './index.js';

const target = z.object({ commit: sha, checkId: fixCheckSchema, file: z.string().max(500),
  line: z.number().int().positive(), explanation: z.string().max(500) });
const claim = z.object({ repo: z.string().regex(/^[\w-]+\/[\w.-]+$/), base: z.string().min(1).max(255),
  protocol: z.literal(2), token: z.string().min(1), target: target.nullable() });
const pushGrant = z.object({ branch: z.string().regex(/^pravah\/fix-[a-z0-9-]+$/), token: z.string().min(1) });

async function run() {
  const id = demoJobId.parse(process.env.PRAVAH_JOB_ID);
  const kind = jobKind.parse(process.env.PRAVAH_JOB_KIND);
  const secret = z.string().min(32).parse(process.env.PRAVAH_WORKER_SECRET);
  const origin = new URL(z.string().url().parse(process.env.PRAVAH_SITE_URL));
  if (origin.protocol !== 'https:') throw new Error('The worker requires HTTPS.');
  const url = new URL('/api/demo/jobs/' + kind + '/' + id, origin);
  const purpose = { POST: 'claim', PATCH: 'publish', PUT: 'result' } as const;
  const request = (method: keyof typeof purpose, body?: string) => fetch(url, {
    method, body, redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: 'Bearer ' + demoToken(secret, purpose[method], kind, id),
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
      const remote = 'https://github.com/' + input.repo + '.git';
      const head = await git(path, ['ls-remote', '--exit-code', '--refs', '--', remote, 'refs/heads/' + input.base], input.token);
      if (head.split('\t')[0] !== commitSha) throw new Error('Run a fresh scan.');
      const reservation = publication.parse({ commit: fix.commit, base: input.base, baseCommit: commitSha,
        model: fix.model, engine: fix.engine, effort: fix.effort });
      const response = await request('PATCH', JSON.stringify(reservation));
      if (!response.ok) throw new Error('Fix publication was not authorized.');
      const { branch, token } = pushGrant.parse(await response.json());
      if (branch !== 'pravah/fix-' + id) throw new Error('Unexpected fix branch.');
      const ref = 'refs/heads/' + branch;
      await git(path, ['push', '--porcelain', '--force-with-lease=' + ref + ':', '--', remote, reservation.commit + ':' + ref], token);
      return { status: 'fix' };
    });
    const encoded = JSON.stringify(jobResult.parse(result));
    if (Buffer.byteLength(encoded) <= maxResultBytes) body = encoded;
  } catch {
    // Target output, credentials and source are kept out of workflow logs.
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const completion = await request('PUT', body).catch(() => null);
    if (completion?.ok && body !== '{"status":"failed"}') return;
    if (kind !== 'fix' || body === '{"status":"failed"}' || (completion && ![409, 503].includes(completion.status))) break;
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('The demo job did not finish successfully.');
}

run().catch(() => {
  console.error('The demo job failed. Inspect its status in Pravah.');
  process.exitCode = 1;
});
