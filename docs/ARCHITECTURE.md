# Architecture

> Stage 3: Plan. Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Decisions: [adr/](adr/0001-record-architecture-decisions.md). Threats: [THREATS.md](THREATS.md).

## Summary

Amplify Gen 3 Basic hosts Next.js, API routes, the GitHub webhook, and managed PostgreSQL in Sydney, Australia (`ap-southeast-2`), the only region where the AWS organization policy permits Amplify. Amplify stores the hosted web credentials except for the GitHub App signing key, which the server reads from Parameter Store in Sydney. GitHub-hosted Actions run public ChaiCart demo jobs outside India. Production scans and fixes run deterministically. Explicit preview AI mode sends requests to OpenAI with a separate key. Indian data residency in Mumbai and a Fargate worker for private repositories remain roadmap work. Hosting Amplify in Mumbai requires a standalone AWS account. [Hosting and data ADR](adr/0005-amplify-gen3-hosting-and-data.md) · [Demo runner ADR](adr/0006-demo-runner-and-residency.md) · [Fix engine ADR](adr/0007-deterministic-fix-engine.md) · [Signing key ADR](adr/0010-sydney-github-app-key.md)

```mermaid
flowchart LR
  browser[Browser] --> web
  github[GitHub] -->|Signed webhook| web
  subgraph sydney["Amplify Gen 3 Basic · Sydney"]
    web["Next.js · Auth.js · API"]
    db[Managed Postgres]
    web --> db
  end
  web -->|Dispatch by job ID| worker["GitHub Actions · outside India"]
  worker -->|Versioned claim, publication grant and result| web
  worker -->|Clone and push reserved branch| github
  web -->|Verify draft commits and publish check| github
  worker -.->|Optional AI mode only| model[OpenAI]
```

Auth.js resolves the user's GitHub App installations. Hosted requests accept only the allowlisted public repository, enforce three scans per user per UTC day, and record job and audit metadata in one transaction before dispatch. A time-limited claim grants a single runner a repository-scoped token. Scans persist structured metadata and report downloads are rendered on demand. Fixes reuse the existing offline verifier before publication. The worker removes its temporary checkout at job end.

The fixer matches PV-01 through PV-04 findings against supported logger calls, cookie-session account routes, and SQLite consent changes. It stages each patch and its tests on a temporary `pravah/fix-*` branch. The verifier installs locked dependencies and runs typecheck and tests with network access disabled and writes confined to the worktree. It re-scans a separate checkout of the candidate commit and requires the target finding to close without new findings before the worker publishes.

The managed database connection is server-only and uses renewable relay credentials through Prisma's PostgreSQL adapter. Browser roles have no application-table grants. The relay's admin role bypasses RLS, so the server checks row ownership before reads and mutations. Amplify applies SQL from the repository-root `migrations/` directory during deployment. Docker Compose and Prisma Migrate provide the local equivalent.

## Guardrail flow (planned for Milestone 7)

The proposed `action/` implementation will scan a PR diff deterministically, post a privacy diff and fail on newly unprotected flows. The current directory is a placeholder.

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
| `FixAttempt` | id, findingId, branch, prUrl, ciStatus, verified, engine, model, effort | Fix PRs and their outcome |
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
