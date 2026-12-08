import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import { PolicyDocument, PolicyStatement, Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';

export const region = 'ap-southeast-2';
export type AmplifyEnvironment = 'preview' | 'production';

export class AmplifyKeyRole extends Stack {
  constructor(scope: Construct, id: string, { environment, ...props }: StackProps & { environment: AmplifyEnvironment }) {
    super(scope, id, props);
    const account = this.account;
    const envArn = `arn:aws:amplifygen3:${region}:${account}:app/pravah/environment/${environment}`;
    const logs = `arn:aws:logs:${region}:${account}:log-group:/aws/amplifygen3/pravah`;
    const groups = [`${logs}/build`, `${logs}/${environment}/runtime-logs.local`];
    const statements = [
      new PolicyStatement({
        actions: ['logs:CreateLogStream', 'logs:PutLogEvents'], resources: groups.map((group) => `${group}:log-stream:*`),
      }),
      new PolicyStatement({
        actions: ['logs:CreateLogGroup'], resources: groups.map((group) => `${group}:*`),
      }),
      new PolicyStatement({
        actions: ['amplifygen3:StartCacheRevalidation', 'amplifygen3:ResetCache'], resources: [`${envArn}/deployment/*`],
      }),
      new PolicyStatement({
        actions: ['amplifygen3:Connect'], resources: [`${envArn}/branch/*`],
        conditions: { StringEquals: { 'aws:ResourceAccount': account } },
      }),
      new PolicyStatement({
        actions: ['signin:CreateOAuth2Token'],
        resources: [`arn:aws:signin:${region}:${account}:service-principal/amplifygen3.amazonaws.com`],
      }),
      new PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [`arn:aws:ssm:${region}:${account}:parameter/pravah/${environment}/github-app-private-key`],
      }),
    ];
    const role = new Role(this, 'ExecutionRole', {
      assumedBy: new ServicePrincipal('amplifygen3.amazonaws.com', {
        conditions: { StringEquals: { 'aws:SourceAccount': account, 'aws:SourceArn': envArn } },
      }),
      inlinePolicies: { AmplifyRuntime: new PolicyDocument({ statements }) },
    });
    new CfnOutput(this, 'RoleArn', { value: role.roleArn });
  }
}
