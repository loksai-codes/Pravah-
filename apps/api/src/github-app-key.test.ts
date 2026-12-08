import { generateKeyPairSync } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { githubAppPrivateKey } from './github-app-key.js';

const send = vi.hoisted(() => vi.fn());
vi.mock('@aws-sdk/client-ssm', async (importOriginal) => ({
  ...await importOriginal<typeof import('@aws-sdk/client-ssm')>(),
  SSMClient: class { send = send; },
}));

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
});

afterEach(() => {
  vi.unstubAllEnvs();
  send.mockReset();
});

it.each(['preview', 'production'])('fetches the %s SecureString on demand', async (environment) => {
  vi.stubEnv('AMPLIFY_ENVIRONMENT_NAME', environment);
  vi.stubEnv('GITHUB_APP_PRIVATE_KEY', undefined);
  const signal = AbortSignal.timeout(1000);
  send.mockResolvedValue({ Parameter: { Type: 'SecureString', Value: privateKey } });
  await expect(githubAppPrivateKey(signal)).resolves.toBe(privateKey);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({
    input: { Name: `/pravah/${environment}/github-app-private-key`, WithDecryption: true },
  }), { abortSignal: signal });
});

it('retains the standalone worker environment format', async () => {
  vi.stubEnv('AMPLIFY_ENVIRONMENT_NAME', undefined);
  vi.stubEnv('GITHUB_APP_PRIVATE_KEY', privateKey.replaceAll('\n', '\\n'));
  await expect(githubAppPrivateKey(AbortSignal.timeout(1000))).resolves.toBe(privateKey);
  expect(send).not.toHaveBeenCalled();
});

it.each([
  { Type: 'String', Value: privateKey },
  { Type: 'SecureString', Value: 'invalid key' },
  undefined,
])('rejects an invalid hosted parameter without falling back to the environment', async (Parameter) => {
  vi.stubEnv('AMPLIFY_ENVIRONMENT_NAME', 'preview');
  vi.stubEnv('GITHUB_APP_PRIVATE_KEY', privateKey);
  send.mockResolvedValue({ Parameter });
  await expect(githubAppPrivateKey(AbortSignal.timeout(1000))).rejects.toThrow('GitHub App private key is unavailable in Parameter Store.');
});

it('redacts service failures and retries on the next request', async () => {
  vi.stubEnv('AMPLIFY_ENVIRONMENT_NAME', 'preview');
  send.mockRejectedValueOnce(new Error('internal response'));
  send.mockResolvedValueOnce({ Parameter: { Type: 'SecureString', Value: privateKey } });
  await expect(githubAppPrivateKey(AbortSignal.timeout(1000))).rejects.toThrow('GitHub App private key is unavailable in Parameter Store.');
  await expect(githubAppPrivateKey(AbortSignal.timeout(1000))).resolves.toBe(privateKey);
});

it('rejects a different Amplify environment before querying Parameter Store', async () => {
  vi.stubEnv('AMPLIFY_ENVIRONMENT_NAME', 'other');
  await expect(githubAppPrivateKey(AbortSignal.timeout(1000))).rejects.toThrow('Unsupported Amplify environment');
  expect(send).not.toHaveBeenCalled();
});
