import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { main } from './hosted-job.js';

const { scan, withClone } = vi.hoisted(() => ({ scan: vi.fn(), withClone: vi.fn() }));
vi.mock('./index.js', () => ({ scanResultFor: scan, withClone }));

const request = vi.fn<typeof fetch>();
const privateFixture = 'private-fixture-value-that-must-stay-out-of-logs';
const processExitCode = process.exitCode;

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  process.exitCode = processExitCode;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', request);
  vi.stubEnv('PRAVAH_JOB_ID', 'testscan000000001');
  vi.stubEnv('PRAVAH_JOB_KIND', 'scan');
  vi.stubEnv('PRAVAH_WORKER_SECRET', privateFixture);
  vi.stubEnv('PRAVAH_SITE_URL', 'https://preview.example.test');
  vi.stubEnv('PRAVAH_DEMO_REPO', 'owner/demo');
});

afterEach(() => {
  process.exitCode = processExitCode;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('names a missing worker setting before sending a claim', async () => {
  vi.stubEnv('PRAVAH_WORKER_SECRET', undefined);

  await main();

  expect(request).not.toHaveBeenCalled();
  expect(process.exitCode).toBe(1);
  expect(console.error).toHaveBeenCalledExactlyOnceWith('Invalid or missing worker setting PRAVAH_WORKER_SECRET.');
});

it.each([307, 401])('reports claim HTTP %i without following redirects or logging the response', async (status) => {
  request.mockResolvedValueOnce(new Response(privateFixture, { status }));

  await main();

  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', redirect: 'manual' });
  expect(process.exitCode).toBe(1);
  expect(console.error).toHaveBeenCalledExactlyOnceWith(`The job claim was rejected (HTTP ${status}).`);
});

it('reports a clone failure while submitting the failed status and suppressing exception details', async () => {
  request.mockResolvedValueOnce(Response.json({
    repo: 'owner/demo', base: 'main', token: privateFixture, protocol: 2, target: null,
  })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  withClone.mockRejectedValueOnce(new Error(privateFixture));

  await main();

  expect(request.mock.calls[1]?.[1]).toMatchObject({ method: 'PUT', body: '{"status":"failed"}' });
  expect(process.exitCode).toBe(1);
  expect(console.error).toHaveBeenCalledExactlyOnceWith('The worker could not clone the demo repository.');
});

it('submits a valid scan result quietly', async () => {
  const report = { commitSha: 'a'.repeat(40), score: 1, nodes: [], fields: [], edges: [], findings: [] };
  request.mockResolvedValueOnce(Response.json({
    repo: 'owner/demo', base: 'main', token: privateFixture, protocol: 2, target: null,
  })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  withClone.mockImplementation(async (_repo: unknown, _token: unknown, task: (path: string) => Promise<unknown>) =>
    task('fixture'));
  scan.mockResolvedValue(report);

  await main();

  expect(request.mock.calls[1]?.[1]).toMatchObject({
    method: 'PUT', body: JSON.stringify({ status: 'scan', report }),
  });
  expect(process.exitCode).toBe(processExitCode);
  expect(console.error).not.toHaveBeenCalled();
});
