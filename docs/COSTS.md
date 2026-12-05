# Costs and guardrails

> Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Decision: [ADR 0002](adr/0002-aws-serverless-in-ap-south-1.md).

A one-month build fits comfortably inside AWS Free Tier credits if you stay serverless and avoid always-on extras such as NAT Gateways.

## AWS Free Tier notes

- Accounts opened on or after 15 July 2025 get $100 in credits at sign-up and can earn up to $100 more. The Free plan ends after six months or when credits run out ([AWS announcement](https://aws.amazon.com/about-aws/whats-new/2025/07/aws-free-tier-credits-month-free-plan), [Free Tier terms](https://aws.amazon.com/free/terms)).
- Older accounts keep the legacy 12-month Free Tier.
- Some high-cost services are not available on the Free plan. Check each service before you build on it.

## Per-service cost notes

These notes are directional, not quotes.

| Layer | AWS service | Cost notes |
| --- | --- | --- |
| Web app | Amplify Hosting | Pay per build minute, GB served and SSR requests; small at demo traffic |
| API | API Gateway (HTTP API) + Lambda | Request-based; near zero at demo scale |
| Job queue | SQS | Request-based; near zero |
| Orchestration | Step Functions (Standard) | Per state transition |
| Workers | ECS Fargate (RunTask) + ECR | Per vCPU-second while a job runs; nothing when idle |
| Database | RDS PostgreSQL (db.t4g.micro, single-AZ) | Largest fixed cost; stop the instance on days you don't work |
| Files | S3 | Very low |
| Secrets | SSM Parameter Store (SecureString) + KMS | Standard parameters are free; avoids Secrets Manager fees |
| Observability | CloudWatch, X-Ray | Keep retention short to limit cost |
| IaC | AWS CDK | Free |
| CI/CD access | IAM OIDC provider | Free |
| Cost control | Budgets + Cost Anomaly Detection | Free at this scale |

## Cost guardrails (day 1)

1. [ ] Create an AWS Budget with email alerts at 50% and 80% of a small monthly amount.
2. [ ] Never create a NAT Gateway. Run Fargate tasks in a public subnet with a public IP and no inbound traffic.
3. [ ] Set CloudWatch log retention to 7 days on every log group.
4. [ ] Put an S3 lifecycle rule on scan artifacts (delete after 30 days).
5. [ ] Use one region, **ap-south-1 (Mumbai)**, so customer data stays in India.
6. [ ] Price the full design in the [AWS Pricing Calculator](https://calculator.aws/) before deploying.

## Cost levers if credits run low

- Drop Step Functions and let one Lambda start the Fargate task directly from SQS.
- Stop RDS on days you don't work.
- Use small models at low effort for high-volume work (see [AGENTS.md](../AGENTS.md#model-and-reasoning-effort-policy)).

The budget amount and the model-API spend cap are not defined yet. See [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
