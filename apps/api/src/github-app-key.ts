import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { createPrivateKey } from 'node:crypto';
import { z } from 'zod';

const environment = z.enum(['preview', 'production']);
const parameter = z.object({ Type: z.literal('SecureString'), Value: z.string().min(1) });
let ssm: SSMClient | undefined;

export async function githubAppPrivateKey(signal: AbortSignal) {
  const hostedEnvironment = process.env.AMPLIFY_ENVIRONMENT_NAME;
  if (hostedEnvironment === undefined) {
    return z.string().min(1).parse(process.env.GITHUB_APP_PRIVATE_KEY).replaceAll('\\n', '\n');
  }

  const parsedEnvironment = environment.safeParse(hostedEnvironment);
  if (!parsedEnvironment.success) throw new Error('Unsupported Amplify environment for GitHub App credentials.');

  try {
    ssm ??= new SSMClient({ region: 'ap-southeast-2', maxAttempts: 2 });
    const { Parameter } = await ssm.send(new GetParameterCommand({
      Name: `/pravah/${parsedEnvironment.data}/github-app-private-key`,
      WithDecryption: true,
    }), { abortSignal: signal });
    const pem = parameter.parse(Parameter).Value;
    const key = createPrivateKey({ key: pem, format: 'pem' });
    if (key.asymmetricKeyType === 'rsa') return key.export({ type: 'pkcs1', format: 'pem' }).toString();
  } catch {
    // SDK and key-parser errors can include sensitive response data.
  }
  throw new Error('GitHub App private key is unavailable in Parameter Store.');
}
