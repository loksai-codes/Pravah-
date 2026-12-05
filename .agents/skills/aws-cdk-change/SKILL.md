---
name: aws-cdk-change
description: Use when adding or changing AWS infrastructure in infra/ with AWS CDK (TypeScript), including IAM roles, Lambda, SQS, Step Functions, Fargate, ECR, RDS, S3, SSM, CloudWatch, Amplify, OIDC or Budgets. Do not use for application code inside apps/ or packages/, and do not use it to introduce a new AWS service without first writing an ADR.
---

# Change infrastructure with CDK

The approved services are listed in `docs/adr/0002-aws-serverless-in-ap-south-1.md`. Region is **ap-south-1** only.

## Inputs

- What needs to change and why
- The ADR that covers it (a new service needs a new ADR, written first)

## Steps

1. Read `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/COSTS.md` and ADR 0002.
2. Create a branch: `infra/<change>`.
3. **Service check:** if the change adds a service that is not in ADR 0002, stop and write a new ADR in `docs/adr/`.
4. **Cost check:** note the cost impact in the PR, using the AWS Pricing Calculator for anything that is not request-based. Reject:
   - Any NAT Gateway
   - Always-on compute that isn't needed
   - Log groups without 7-day retention
   - S3 artifact buckets without the 30-day lifecycle rule
5. **Least privilege:** grant only the actions and resource ARNs needed. Prefer CDK `grant*` helpers. No `*` actions or resources without an ADR.
6. **Security defaults:** KMS encryption on RDS and S3, S3 public access blocked, Fargate security groups with no inbound rules, secrets read from SSM SecureString, stack region pinned to `ap-south-1`.
7. Add or update CDK assertion tests (`infra/test/*.test.ts`) for the security defaults above.
8. Run `cdk synth` and `cdk diff` (TODO until tooling exists), and paste the diff summary into the PR.
9. Deploy only through the CI pipeline via OIDC (staging on merge to `main`, production on tag `v*`). Never deploy from a laptop with long-lived keys.
10. Update `docs/ARCHITECTURE.md` and `docs/COSTS.md` if anything changed.
11. Log evidence with `log-evidence`.

## Outputs

- CDK changes, assertion tests, `cdk diff` output in the PR, updated docs

## Files touched

- `infra/**`
- `docs/ARCHITECTURE.md`, `docs/COSTS.md`, `docs/adr/*` (if a new service)
- `evidence/<date>-<slug>.md`, `evidence/stage-index.md`

## Done checklist

- [ ] No new service without an ADR; no NAT Gateway
- [ ] Least-privilege IAM; no wildcards
- [ ] Encryption, retention and lifecycle rules in place; region ap-south-1
- [ ] `cdk diff` reviewed and attached
- [ ] Assertion tests pass
- [ ] Evidence entry written (suggested: frontier model, medium effort; small/low for templated deploy work)
