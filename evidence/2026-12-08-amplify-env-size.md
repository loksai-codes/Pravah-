# Amplify preview binding size

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Deploy |
| **task** | Prepare the Sydney preview fix for Amplify’s 4,096-byte binding limit. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | The fix spans a credential store, Amplify execution permissions, and GitHub App signing in existing hosted job paths. |
| **prompt** | Verify how Gen 3 counts bindings, choose a secure runtime store permitted in Sydney, remove unused bindings, and submit a verified PR without deploying. |
| **outcome** | Confirmed Sydney Parameter Store read access using dummy data and validated the synthesized role through CloudFormation. Moved the hosted PEM to an on-demand Parameter Store lookup and documented the cutover. Workspace build, lint, typecheck and unit tests passed. A search of 32 browser JavaScript assets found no key-loading identifiers or PEM markers. AWS changes and hosted smoke tests remain pending. |
| **retries** | Three verification retries. Turbo selected a global pnpm during the first build and lint attempts, so both were rerun via the pinned pnpm shim. The first CDK test exceeded Vitest’s five-second Windows timeout. Both role assertions passed with a targeted timeout and bootstrapless synthesis. |
| **PR / commit** | [Implementation commit `63f84d1`](https://github.com/loksai-codes/Pravah-/commit/63f84d11fe411906a9fc098a6f47e446ec2200f0) |
| **time spent** | Approximately 70 minutes elapsed from branch setup to local verification and commit. Human time was not measured. |

## Notes

AWS CLI 2.43.3 showed masked secrets and no native Secrets Manager or Parameter Store integration. A Sydney `ssm get-parameter` for a dummy name returned `ParameterNotFound`. Read-only Sydney calls to Systems Manager, KMS, CloudFormation, and Secrets Manager also reached the APIs. Those results reflect the CLI identity and leave runtime-role access to be checked after the cutover.

Removing the roughly 1.7 KB PEM and five non-secret bindings is expected to bring the reported 4,497-byte merge to roughly 2.6 KB, with no replacement Amplify bindings. Exact headroom depends on the uploaded PEM’s byte length and later changes. [Amplify variable limit](https://docs.aws.amazon.com/amplify/latest/userguide/environment-variables.html)
