# ADR 0002: AWS serverless architecture in ap-south-1

For the Milestone 6 competition deployment, see [ADR 0005](0005-amplify-gen3-hosting-and-data.md) and [ADR 0006](0006-demo-runner-and-residency.md). The architecture below remains a private-workload roadmap. See [ADR 0009](0009-sydney-region-due-to-org-policy.md) for the current Sydney deployment and the Mumbai prerequisite.

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Project maintainer

## Context and problem statement

Pravah must clone customer repos, run Semgrep and `codex exec` (which can take longer than 15 minutes), store findings, and serve a dashboard. It is a one-month solo build that must fit inside AWS Free Tier credits. Its customers are Indian startups with DPDP duties, so where data lives matters.

Where and how should Pravah run?

## Decision drivers

- Low or zero cost when idle
- Jobs longer than the 15-minute Lambda limit
- Keep private-repository processing in the Mumbai region in the future private-workload design
- Everything defined in code and deployable from CI without long-lived keys
- Least privilege and a small attack surface

## Considered options

1. **Serverless on AWS in ap-south-1:** Amplify, API Gateway + Lambda, SQS, Step Functions, ECS Fargate (RunTask) + ECR, RDS PostgreSQL, S3, SSM Parameter Store + KMS, CloudWatch + X-Ray, CDK, IAM OIDC, Budgets
2. The same design without Step Functions: one Lambda starts the Fargate task directly from SQS
3. Always-on containers or VMs

## Decision outcome

Chosen option: **option 1**. Option 2 is the documented fallback if time is short.

### Consequences

- Good: almost nothing is billed when idle. Fargate bills per vCPU-second only while a job runs.
- Good: Fargate removes the 15-minute limit for scans and fix agents.
- Goal: host future private workloads in Mumbai with no cross-region replication.
- Good: CDK + OIDC means no long-lived AWS keys.
- Bad: RDS (db.t4g.micro, single-AZ) is the largest fixed cost. Stop it on days you don't work.
- Bad: single-AZ RDS has no high availability. That is acceptable for the MVP.
- Neutral: Step Functions bills per state transition.

### Constraints that come with this decision

- **No NAT Gateway.** Fargate tasks run in a public subnet with a public IP and no inbound traffic.
- Secrets live in SSM Parameter Store SecureString, not Secrets Manager, to avoid its fees.
- CloudWatch log retention is 7 days. The S3 artifact lifecycle deletes after 30 days.
- AWS Budget alerts at 50% and 80% from day 1.
- Any new AWS service needs its own ADR. This applies to EventBridge for nightly re-scans (see [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

## More information

- [COSTS.md](../COSTS.md)
- [ARCHITECTURE.md](../ARCHITECTURE.md)
