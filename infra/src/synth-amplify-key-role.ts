import { App, BootstraplessSynthesizer } from 'aws-cdk-lib';
import { AmplifyKeyRole, region } from './amplify-key-role.js';

const [account, environment] = process.argv.slice(2);
if (!/^\d{12}$/.test(account ?? '') || (environment !== 'preview' && environment !== 'production')) {
  throw new Error('Usage: synth:amplify-key-role <AWS account ID> <preview|production>');
}

const app = new App({ outdir: 'cdk.out' });
new AmplifyKeyRole(app, `pravah-amplify-key-role-${environment}`, {
  env: { account, region }, environment, synthesizer: new BootstraplessSynthesizer(),
});
app.synth();
