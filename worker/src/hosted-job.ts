import { demoJobId, demoToken, jobKind, jobResult, maxResultBytes, publication, scanResult, sha } from '@pravah/api';
import { fixCheckSchema } from '@pravah/fixer';
import { z } from 'zod';
import { git, scanResultFor, withClone } from './index.js';
import { HostedFixFailure, verifyHostedFix } from './hosted-fix.js';

const target = z.object({ commit: sha, checkId: fixCheckSchema, file: z.string().max(500),
  line: z.number().int().positive(), explanation: z.string().max(500) });
const claim = z.object({ repo: z.string().regex(/^[\w-]+\/[\w.-]+$/), base: z.string().min(1).max(255),
  protocol: z.literal(2), token: z.string().min(1), target: target.nullable() });
const pushGrant = z.object({ branch: z.string().regex(/^pravah\/fix-[a-z0-9-]+$/), token: z.string().min(1) });
class HostedJobFailure extends Error {}

function setting<T>(name: string, schema: z.ZodType<T>): T {
  const parsed = schema.safeParse(process.env[name]);
  if (!parsed.success) throw new HostedJobFailure(`Invalid or missing worker setting ${name}.`);
  return parsed.data;
}

async function run() {
  const id = setting('PRAVAH_JOB_ID', demoJobId);
  const kind = setting('PRAVAH_JOB_KIND', jobKind);
  const secret = setting('PRAVAH_WORKER_SECRET', z.string().min(32));
  const origin = new URL(setting('PRAVAH_SITE_URL', z.string().url()));
  if (origin.protocol !== 'https:') throw new HostedJobFailure('PRAVAH_SITE_URL must use HTTPS.');
  const url = new URL('/api/demo/jobs/' + kind + '/' + id, origin);
  const purpose = { POST: 'claim', PATCH: 'publish', PUT: 'result' } as const;
  const request = (method: keyof typeof purpose, body?: string) => fetch(url, {
    method, body, redirect: 'manual', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: 'Bearer ' + demoToken(secret, purpose[method], kind, id),
      'Content-Type': 'application/json' },
  });
  const response = await request('POST').catch(() => {
    throw new HostedJobFailure('The claim request did not complete.');
  });
  if (!response.ok) throw new HostedJobFailure(`The job claim was rejected (HTTP ${response.status}).`);
  let body = '{"status":"failed"}';
  let phase = 'validate the claim response';
  let processingFailure: HostedJobFailure | undefined;
  try {
    const input = claim.parse(await response.json());
    if (input.repo.toLowerCase() !== process.env.PRAVAH_DEMO_REPO?.toLowerCase()) {
      throw new HostedJobFailure('The claimed repository does not match PRAVAH_DEMO_REPO.');
    }
    const repo = { fullName: input.repo, defaultBranch: input.base };
    phase = 'clone the demo repository';
    const result = await withClone(repo, input.token, async (path) => {
      phase = kind === 'scan' ? 'scan the demo repository' : 'prepare the verified fix';
      if (kind === 'scan') return { status: 'scan', report: scanResult.parse(await scanResultFor(path)) };
      const finding = target.parse(input.target);
      const fix = await verifyHostedFix(path, finding, [secret, input.token, process.env.CODEX_API_KEY ?? '']);
      const commitSha = finding.commit;
      phase = 'confirm the scanned base';
      const remote = 'https://github.com/' + input.repo + '.git';
      const head = await git(path, ['ls-remote', '--exit-code', '--refs', '--', remote, 'refs/heads/' + input.base], input.token);
      if (head.split('\t')[0] !== commitSha) throw new HostedFixFailure('ChaiCart advanced since the scan. Run a fresh scan.', 'stale-base');
      const reservation = publication.parse({ commit: fix.commit, base: input.base, baseCommit: commitSha,
        model: fix.model, engine: fix.engine, effort: fix.effort, behaviour: fix.behaviour });
      phase = 'request authorization to publish the fix';
      const response = await request('PATCH', JSON.stringify(reservation));
      if (!response.ok) throw new HostedJobFailure(`Fix publication was rejected (HTTP ${response.status}).`);
      const { branch, token } = pushGrant.parse(await response.json());
      if (branch !== 'pravah/fix-' + id) throw new Error('Unexpected fix branch.');
      const ref = 'refs/heads/' + branch;
      phase = 'push the verified fix';
      await git(path, ['push', '--porcelain', '--force-with-lease=' + ref + ':', '--', remote, reservation.commit + ':' + ref], token);
      return { status: 'fix' };
    });
    phase = 'encode the job result';
    const encoded = JSON.stringify(jobResult.parse(result));
    if (Buffer.byteLength(encoded) > maxResultBytes) throw new HostedJobFailure('The job result exceeds the size limit.');
    body = encoded;
  } catch (error) {
    if (error instanceof HostedFixFailure && error.code)
      body = JSON.stringify({ status: 'failed', failureCode: error.code });
    processingFailure = error instanceof HostedJobFailure || error instanceof HostedFixFailure
      ? new HostedJobFailure(error.message)
      : new HostedJobFailure(`The worker could not ${phase}.`);
  }
  let completion: Response | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    completion = await request('PUT', body).catch(() => null);
    if (completion?.ok) {
      if (processingFailure) throw processingFailure;
      return;
    }
    if (kind !== 'fix' || processingFailure || (completion && ![409, 503].includes(completion.status))) break;
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const resultFailure = completion
    ? `The job result was rejected (HTTP ${completion.status}).`
    : 'The job result request did not complete.';
  throw new HostedJobFailure(processingFailure ? `${processingFailure.message} ${resultFailure}` : resultFailure);
}

/** Runs one hosted job. Resolves when it finishes; failures set process.exitCode instead of rejecting. */
export function main() {
  return run().catch((error: unknown) => {
    // Only worker-defined diagnostics reach workflow logs.
    console.error(error instanceof HostedJobFailure ? error.message : 'The demo job failed. Inspect its status in Pravah.');
    process.exitCode = 1;
  });
}
