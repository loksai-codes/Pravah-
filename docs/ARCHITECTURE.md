# Architecture

> Stage 3: Plan. Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Decisions: [adr/](adr/0001-record-architecture-decisions.md). Threats: [THREATS.md](THREATS.md).

## Summary

The browser talks to the Amplify dashboard, which calls the API. GitHub webhooks hit the same API. The API queues a job, and an ephemeral Fargate worker (image from ECR) clones the repo, scans, classifies and runs fix agents. It writes results to PostgreSQL and reports to S3. Only two things leave AWS: model calls to OpenAI and fix PRs back to GitHub.

Everything runs in **ap-south-1 (Mumbai)**.

## Components

| Component | Code | AWS service | Responsibility |
| --- | --- | --- | --- |
| Dashboard | `apps/web` | Amplify Hosting | Next.js (App Router) UI: inventory, flow map (React Flow), report, fixes |
| API | `apps/api` | API Gateway (HTTP API) + Lambda | REST API, GitHub webhooks (HMAC verified), enqueues jobs |
| Queue | — | SQS + dead-letter queue | Scan and fix jobs |
| Orchestrator | — | Step Functions (Standard) | scan → classify → check → fix → verify, with retries |
| Worker | `worker/` | ECS Fargate (RunTask) + ECR | Clones the repo, runs scanner, classifier, checks, `codex exec` fix agents, verifier |
| Scanner | `packages/scanner` | (in worker) | ts-morph extractors, Prisma schema parser |
| Classifier | `packages/classifier` | (in worker) → OpenAI API | Deterministic name/type labels with an optional structured-output ambiguity pass |
| Graph | `packages/graph` | (in worker) | Builds source → store → sink edges |
| Checks | `packages/checks` | (in worker) | PV-01..PV-08 YAML + evaluators |
| Fixer | `packages/fixer` | (in worker) → OpenAI (Codex) | Fix agents on `pravah/fix-*` branches |
| Verifier | `packages/verifier` | (in worker) | Re-scan + GitHub check status |
| DB | `packages/db` | RDS PostgreSQL (db.t4g.micro, single-AZ) | Prisma schema and migrations |
| Files | — | S3 | Reports (PDF/JSON), scan artifacts; 30-day lifecycle |
| Secrets | — | SSM Parameter Store (SecureString) + KMS | GitHub App key, OpenAI API key, webhook secret |
| Observability | — | CloudWatch (7-day retention), X-Ray | Logs, metrics, alarms |
| Guardrail | `action/` | GitHub Actions | Privacy diff on every PR |
| IaC | `infra/` | AWS CDK (TypeScript) | All resources; deployed via GitHub OIDC |
| Cost control | `infra/` | AWS Budgets + Cost Anomaly Detection | Alerts at 50% / 80% |

**Simpler alternative if time is short:** drop Step Functions and let one Lambda start the Fargate task directly from SQS. Record that choice in an ADR if you take it.

The scanner resolves TypeScript source with ts-morph and parses Prisma schemas with DMMF. It validates the inventory with Zod and records repository-relative file and line evidence. The Node.js CLI can also run the scanner, classifier, graph and checks locally and render JSON, Markdown or printable HTML. See [ADR 0004](adr/0004-ts-morph-for-extraction.md) and [scanner usage](../packages/scanner/README.md).

For local fixes, the fixer pins the target commit, invokes Codex in a temporary workspace and passes the candidate to the deterministic verifier. The verifier runs target scripts in an offline sandbox and checks a clean copy of the candidate's committed tree. The fixer writes JSONL attempt records for the evidence pack.

## AWS architecture

```mermaid
flowchart LR
  user["Browser"]
  gh["GitHub<br/>(App, webhooks, PRs)"]
  openai["OpenAI API<br/>(classifier, Codex)"]

  subgraph aws["AWS ap-south-1 (Mumbai)"]
    amplify["Amplify Hosting<br/>Next.js dashboard"]
    apigw["API Gateway<br/>HTTP API"]
    lambda["Lambda<br/>API + webhooks"]
    sqs["SQS<br/>jobs + DLQ"]
    sfn["Step Functions<br/>workflow"]
    fargate["ECS Fargate<br/>ephemeral worker"]
    ecr["ECR<br/>worker image"]
    rds[("RDS PostgreSQL")]
    s3[("S3<br/>reports, artifacts")]
    ssm["SSM Parameter Store<br/>+ KMS"]
    cw["CloudWatch + X-Ray"]
  end

  user --> amplify
  amplify --> apigw
  gh -- webhooks --> apigw
  apigw --> lambda
  lambda --> sqs
  sqs --> sfn
  sfn --> fargate
  ecr -. image .-> fargate
  lambda --> rds
  fargate --> rds
  fargate --> s3
  ssm -. secrets .-> lambda
  ssm -. secrets .-> fargate
  lambda -. logs .-> cw
  fargate -. logs .-> cw
  fargate -- model calls --> openai
  fargate -- clone, fix PRs --> gh
```

> The original diagram in the project doc is embedded content that this file does not reproduce exactly. This version is rebuilt from the services table. See [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

## GitHub App access

The app uses `contents: read & write`, `pull_requests: write`, and `checks: write`. Short-lived installation tokens are scoped to one repository. Contents write is used only to push `pravah/fix-*` branches. A repository ruleset blocks default-branch pushes, and branch protection requires review before merge. [ADR 0003](adr/0003-github-app-permissions.md)

Milestone 5 runs Next.js and a separate local worker against PostgreSQL. The web process records jobs and audit rows in one transaction. The worker claims queued rows and executes the scan or fix using the same job interface that Milestone 6 will implement on AWS. See [GitHub App setup](GITHUB_APP_SETUP.md).

## Request flow (dashboard)

1. The browser loads the dashboard from Amplify. Auth.js handles the GitHub OAuth session.
2. The dashboard calls API Gateway, which routes to Lambda. Lambda validates input with Zod and reads or writes RDS via Prisma.
3. Rate limits apply at API Gateway. CSRF protection is applied to state-changing requests.

## Job flow (scan → fix → verify)

```mermaid
sequenceDiagram
  participant U as User
  participant API as API (Lambda)
  participant Q as SQS
  participant SF as Step Functions
  participant W as Fargate worker
  participant AI as OpenAI
  participant GH as GitHub
  participant DB as RDS

  U->>API: Start scan
  API->>DB: Scan(status=queued)
  API->>Q: enqueue scan job
  Q->>SF: start execution
  SF->>W: RunTask (scan)
  W->>GH: clone with short-lived installation token
  W->>W: extract (ts-morph, Prisma DMMF)
  W->>AI: classify scrubbed snippets
  W->>W: build flow graph, run PV-01..PV-08
  W->>DB: DataField, FlowEdge, Finding
  W->>W: delete clone
  U->>API: Fix finding
  API->>Q: enqueue fix job
  SF->>W: RunTask (fix)
  W->>AI: codex exec (sandboxed)
  W->>GH: push pravah/fix-* and open PR
  GH-->>W: CI status
  W->>W: verifier re-scans the branch
  W->>DB: FixAttempt(verified)
```

## Guardrail flow

A PR on a customer repo runs the `action/` GitHub Action. It scans the diff deterministically, posts a privacy diff, and fails when new personal data reaches a sink with no classification or protection. A small model is used only to explain a failure.

## Nightly re-scan (Automate stage)

The 30-day plan schedules a nightly re-scan with EventBridge. EventBridge is not in the services table yet. See [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).

## Data model (PostgreSQL via Prisma)

| Table | Key fields | Purpose |
| --- | --- | --- |
| `User` | id, githubId, email, createdAt | Pravah's own users (minimal data) |
| `Repo` | id, userId, installationId, fullName, defaultBranch | Connected repos |
| `Scan` | id, repoId, commitSha, status, startedAt, finishedAt, score | One run of the pipeline |
| `DataField` | id, scanId, model, field, category, confidence, confirmedBy | Inventory entries |
| `FlowEdge` | id, scanId, fromNode, toNode, kind (source/store/sink), file, line | The flow graph |
| `Finding` | id, scanId, checkId, severity, file, line, status | Check results |
| `FixAttempt` | id, findingId, branch, prUrl, ciStatus, verified, model, effort | Fix PRs and their outcome |
| `AuditLog` | id, actor, action, target, at | Who did what, for Pravah's own accountability |

```mermaid
erDiagram
  User ||--o{ Repo : owns
  Repo ||--o{ Scan : has
  Scan ||--o{ DataField : finds
  Scan ||--o{ FlowEdge : maps
  Scan ||--o{ Finding : reports
  Finding ||--o{ FixAttempt : "fixed by"
```

## Tech stack

See the stack table in the [README](../README.md#tech-stack).
