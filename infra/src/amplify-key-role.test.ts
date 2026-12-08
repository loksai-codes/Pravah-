import { App, BootstraplessSynthesizer } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { it } from 'vitest';
import { AmplifyKeyRole, region } from './amplify-key-role.js';

it.each(['preview', 'production'] as const)('limits the %s execution role to documented actions and its own key', (environment) => {
  const account = '123456789012';
  const template = Template.fromStack(new AmplifyKeyRole(new App(), 'RoleStack', {
    env: { account, region }, environment, synthesizer: new BootstraplessSynthesizer(),
  }));
  const envArn = `arn:aws:amplifygen3:${region}:${account}:app/pravah/environment/${environment}`;
  template.resourceCountIs('AWS::IAM::Role', 1);
  template.hasResourceProperties('AWS::IAM::Role', {
    ManagedPolicyArns: Match.absent(),
    AssumeRolePolicyDocument: { Statement: Match.exact([{
      Action: 'sts:AssumeRole', Effect: 'Allow', Principal: { Service: 'amplifygen3.amazonaws.com' },
      Condition: { StringEquals: { 'aws:SourceAccount': account, 'aws:SourceArn': envArn } },
    }]) },
    Policies: [{
      PolicyName: 'AmplifyRuntime',
      PolicyDocument: { Statement: [
        { Action: ['logs:CreateLogStream', 'logs:PutLogEvents'], Effect: 'Allow', Resource: [
          `arn:aws:logs:${region}:${account}:log-group:/aws/amplifygen3/pravah/build:log-stream:*`,
          `arn:aws:logs:${region}:${account}:log-group:/aws/amplifygen3/pravah/${environment}/runtime-logs.local:log-stream:*`,
        ] },
        { Action: 'logs:CreateLogGroup', Effect: 'Allow', Resource: [
          `arn:aws:logs:${region}:${account}:log-group:/aws/amplifygen3/pravah/build:*`,
          `arn:aws:logs:${region}:${account}:log-group:/aws/amplifygen3/pravah/${environment}/runtime-logs.local:*`,
        ] },
        { Action: ['amplifygen3:StartCacheRevalidation', 'amplifygen3:ResetCache'], Effect: 'Allow', Resource: `${envArn}/deployment/*` },
        { Action: 'amplifygen3:Connect', Effect: 'Allow', Resource: `${envArn}/branch/*`,
          Condition: { StringEquals: { 'aws:ResourceAccount': account } } },
        { Action: 'signin:CreateOAuth2Token', Effect: 'Allow', Resource: `arn:aws:signin:${region}:${account}:service-principal/amplifygen3.amazonaws.com` },
        { Action: 'ssm:GetParameter', Effect: 'Allow', Resource: `arn:aws:ssm:${region}:${account}:parameter/pravah/${environment}/github-app-private-key` },
      ] },
    }],
  });
}, 20_000);
