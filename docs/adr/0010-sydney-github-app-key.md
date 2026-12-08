# ADR 0010 — GitHub App key storage in Sydney

- **Status** — Accepted for the hosted demo.
- **Date** — 2026-12-08

Store each Amplify environment’s GitHub App PEM as a Standard Systems Manager Parameter Store `SecureString` in `ap-southeast-2`, encrypted with the AWS-managed `aws/ssm` key. This applies the Parameter Store choice in [ADR 0002](0002-aws-serverless-in-ap-south-1.md) to the Sydney architecture in [ADR 0009](0009-sydney-region-due-to-org-policy.md). The server fetches the parameter on demand when it mints an installation token. The PEM stays out of the deployment bindings and repository. [Parameter Store encryption](https://docs.aws.amazon.com/systems-manager/latest/userguide/secure-string-parameter-kms-encryption.html)

Gen 3 needs full permissions mode to call an AWS service without a first-party integration. Replace the Amplify-created role with a dedicated CDK role before running in full mode. The role trusts only the same app and environment, can read only that environment’s parameter, and has the documented Gen 3 permissions for database access, logs and cache revalidation. The resource wildcards cover the app’s build log streams and the selected environment’s log streams, deployments and database branches. Amplify allocates their identifiers. Keep Git-triggered builds restricted to trusted changes because builds can use the environment role. [Amplify execution roles](https://docs.aws.amazon.com/amplify/latest/userguide/add-IAM-roles.html)

Keep the other hosted credentials in Amplify secrets. Source-control the hosted public ChaiCart repository name and ID and the workflow repository. Keep environment-specific OAuth and webhook settings configurable. [Cutover and rotation commands](../DEPLOY.md#store-the-github-app-pem)
