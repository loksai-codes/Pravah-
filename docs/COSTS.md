# Milestone 6 costs

The judging deployment targets AWS Amplify Gen 3 Basic in Sydney (`ap-southeast-2`). The plan is USD 0 with no chargeable Basic overage. Reaching a limit can pause compute, block deploys, or stop serving the dashboard. [Amplify pricing](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

| Meter | Monthly Basic allowance | How we control usage |
| --- | --- | --- |
| Build and server CPU and memory | 5 vCPU-hours and 400 GB-hours | Run checks in GitHub CI; restrict preview source branches; disable push deploys |
| Delivery | 1 million CDN requests and 100 GB transfer | Static landing page, bounded job output and reports |
| Managed backend | 100 BCU-hours per backend; one BCU maximum | Three scans per user per UTC day; one authenticated database check daily |
| Managed database storage | 2 GB-months account-wide, with a 1 GiB ceiling per branch | Retain structured metadata; review usage and staging branches |
| CloudWatch | Separate from Amplify | Sample access logs, keep retention short, and review ingest, archive and query usage |
| Parameter Store | Standard parameters at standard throughput incur no additional charge | One GitHub App key per environment, encrypted under the AWS-managed key. [Systems Manager pricing](https://aws.amazon.com/systems-manager/pricing/) |
| GitHub Actions | Standard public runners are included | Public demo only; bounded jobs; no source artifacts |
| OpenAI | Separate API usage | Dedicated demo project and hard spend limit, limited model access, bounded per-job effort |

Keep the included TLS URL and firewall. The demo creates no NAT Gateway, VPC connector, custom DNS zone, WAF ACL, Fargate, ECR, separate RDS, S3, SQS, API Gateway, or Step Functions resources. Review account credit eligibility and expiry before provisioning any separate paid resources. Monitor usage and inactivity before judging with [DEPLOY.md](DEPLOY.md).
