# ADR 0009 — Sydney hosting under the AWS organization policy

- **Status** — Accepted for the current Amplify deployment
- **Date** — 2026-12-08

The AWS account belongs to an organization whose service control policy denies Amplify in every region except Sydney (`ap-southeast-2`). Amplify Gen 3 hosts Pravah's Next.js app and managed PostgreSQL in Sydney, Australia. The deployment runbook selects Sydney for CLI operations. [Deployment runbook](../DEPLOY.md)

GitHub-hosted Actions runners still execute scans and fixes for the allowlisted public ChaiCart demo outside India. Amplify stores account metadata, findings and audit records in Australia. [Demo runner ADR](0006-demo-runner-and-residency.md) · [Threat model](../THREATS.md)

Indian data residency in Mumbai (`ap-south-1`) remains a roadmap item and requires a standalone AWS account. The earlier Mumbai private-workload architecture remains a roadmap design. [Private workload ADR](0002-aws-serverless-in-ap-south-1.md)
