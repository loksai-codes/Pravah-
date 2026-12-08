<div align="center">

# Pravah

### प्रवाह · "flow"

**See where your users' data flows — and fix it before it leaks.**

An AI privacy engineer for Indian startups.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![AWS ap-southeast-2](https://img.shields.io/badge/AWS-ap--southeast--2%20(Sydney)-FF9900?logo=amazonwebservices&logoColor=white)
![Built with Codex](https://img.shields.io/badge/built%20with-Codex-412991?logo=openai&logoColor=white)
![Status: in development](https://img.shields.io/badge/status-in%20development-yellow)

</div>

> [!NOTE]
> Pravah is in early development. This repo currently contains documentation only, and no application code yet.

## Contents

- [What is Pravah?](#what-is-pravah)
- [Why now](#why-now)
- [How it works](#how-it-works)
- [Features](#features)
- [The eight checks](#the-eight-checks)
- [Built on AWS Amplify](#built-on-aws-amplify)
- [Tech stack](#tech-stack)
- [Repository structure](#repository-structure)
- [Quick start](#quick-start)
- [Built with Codex: the lifecycle](#built-with-codex-the-lifecycle)
- [Model and reasoning-effort discipline](#model-and-reasoning-effort-discipline)
- [Roadmap](#roadmap)
- [Security and privacy](#security-and-privacy)
- [Not legal advice](#not-legal-advice)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## What is Pravah?

Pravah reads a GitHub repo, maps every flow of personal data, links each risk to the DPDP Act and Rules, and opens tested pull requests that fix what code can fix. Teams at Indian startups often have no privacy engineer and can't see where personal data is collected, stored, shared or leaked in their own code. Pravah gives them a personal-data inventory, a flow map (sources → stores → sinks), a DPDP readiness report, fix PRs with tests, and a CI guardrail that blocks new regressions. The MVP supports TypeScript repos using Next.js or Express with Prisma, with the dashboard and database hosted on AWS in Sydney (`ap-southeast-2`).

## Why now

India's DPDP Rules were notified in **November 2025** with an **18-month phased timeline**. Penalties reach ₹250 crore for failed security safeguards ([PIB backgrounder](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)).

## How it works

```mermaid
flowchart LR
  A["Connect<br/>GitHub App"] --> B["Scan<br/>ts-morph"]
  B --> C["Classify<br/>small model, low effort"]
  C --> D["Map<br/>source → store → sink"]
  D --> E["Check<br/>PV-01..PV-08"]
  E --> F["Fix<br/>Deterministic patch → PR"]
  F --> G["Verify<br/>re-scan + CI"]
  G --> H["Guard<br/>PR GitHub Action"]
  H -. every new PR .-> B
```

1. **Connect:** sign in with GitHub and install the Pravah GitHub App on one repo.
2. **Scan:** an ephemeral job clones the repo and extracts Prisma fields, routes, form handlers, logger calls, SDK calls and outbound HTTP.
3. **Classify:** a small, fast model labels each field (contact, government ID, financial, location, health, age/child) with a confidence score. Low-confidence labels go to a review queue.
4. **Map:** Pravah builds a flow graph from **sources** (forms, APIs) to **stores** (tables) to **sinks** (logs, analytics, payment and email processors, exports).
5. **Check:** a rule engine runs eight DPDP-related checks. Each finding cites the related duty, plus the file and line.
6. **Fix:** Pravah generates a deterministic patch and tests for supported findings on a `pravah/fix-*` branch.
7. **Verify:** Pravah re-scans the branch and waits for CI. A fix PR is kept only if the finding closes and the tests pass.
8. **Guard:** a GitHub Action posts a "privacy diff" on every PR and fails when new personal data reaches an unprotected sink.

**What Pravah will never do:** declare a company "compliant", give legal opinions, or merge code without a human.

## Features

| | Feature |
| --- | --- |
| ▸ | GitHub sign-in and GitHub App install |
| ▸ | Repo scan with progress and history |
| ▸ | Personal-data inventory with file/line evidence and confidence |
| ▸ | Flow map view (source → store → sink) |
| ▸ | DPDP readiness report (web page + PDF export) |
| ▸ | One-click fix PRs for code-fixable findings |
| ▸ | Re-scan verification and a before/after score |
| ▸ | PR guardrail GitHub Action |

## The eight checks

| ID | Check | Related DPDP duty | Auto-fix in MVP |
| --- | --- | --- | --- |
| PV-01 | PII in plaintext logs | Reasonable security safeguards | ✓ redaction middleware |
| PV-02 | No erasure path | Rights of the Data Principal (erasure) | ✓ erase endpoint |
| PV-03 | No data-access export | Rights of the Data Principal (access) | ✓ export endpoint |
| PV-04 | Collection without consent record | Notice and consent | ✓ consent table + middleware |
| PV-05 | Third-party processors receive PII | Processor accountability | ✗ listed in report |
| PV-06 | Child data without parental consent | Verifiable parental consent | ✗ flagged |
| PV-07 | No log retention setting | Security safeguards (log retention) | ✗ flagged |
| PV-08 | No breach runbook | Breach intimation | ◐ template only |

The full catalogue is in [docs/CHECKS.md](docs/CHECKS.md). The legal wording is pending lawyer review.

## Built on AWS Amplify

The competition deployment uses **AWS Amplify Gen 3 Basic** for the Next.js dashboard, GitHub webhook, API routes, HTTPS previews, and managed Postgres in Sydney (`ap-southeast-2`). The AWS organization policy permits Amplify only in Sydney. GitHub-hosted Actions run scans and fixes for one allowlisted public ChaiCart repository outside India. Indian data residency in Mumbai and a Fargate worker for private repositories are roadmap items. The Mumbai deployment requires a standalone AWS account. See [deployment instructions](docs/DEPLOY.md) and [architecture](docs/ARCHITECTURE.md).

**Zero-cost by default.** Scans and supported PV-01 through PV-04 fixes use local rules and deterministic code transforms. Typecheck, tests, and the re-scan still gate publication. Model usage requires explicit configuration.

## Tech stack

| Area | Choice |
| --- | --- |
| Language | TypeScript (Node.js 22.12+ for the dashboard and managed database adapter) |
| Frontend | Next.js (App Router), Tailwind, shadcn/ui, React Flow |
| Auth | Auth.js with GitHub OAuth |
| Code analysis | ts-morph (TypeScript compiler API), Prisma DMMF parser |
| Fixes | Deterministic ts-morph transforms, offline Codex sandbox, optional OpenAI via `codex exec` |
| GitHub | GitHub App via Octokit; GitHub Actions |
| Data | PostgreSQL (RDS), Prisma ORM, S3 |
| Testing | Vitest, Playwright, scanner extractor tests, prompt-injection fixtures |
| Hosting and jobs | AWS Amplify Gen 3 Basic, Docker Compose for local Postgres, GitHub Actions for demo jobs |
| Monitoring | CloudWatch, X-Ray, Sentry (optional) |

## Repository structure

Folders marked *(planned)* don't exist yet.

```
pravah/
├─ AGENTS.md                 # rules Codex follows in this repo
├─ .agents/skills/           # reusable Codex skills
├─ docs/                     # problem, spec, architecture, threats, checks, ADRs
├─ evidence/                 # Codex Evidence Pack: one entry per Codex task
├─ apps/
│  ├─ web/                   # (planned) Next.js dashboard (Amplify)
│  └─ api/                   # (planned) Lambda handlers: REST API + webhooks
├─ packages/
│  ├─ scanner/               # ts-morph extractors
│  ├─ classifier/            # (planned) LLM field labelling
│  ├─ graph/                 # (planned) source → store → sink flow graph
│  ├─ checks/                # (planned) PV-01..PV-08 as YAML + evaluators
│  ├─ fixer/                 # deterministic fixes and optional Codex agents
│  ├─ verifier/              # local typecheck, tests and re-scan
│  └─ db/                    # (planned) Prisma schema and migrations
├─ worker/                   # Local and hosted demo job runners
├─ action/                   # (planned) PR guardrail GitHub Action
├─ infra/                    # (planned) AWS CDK stacks
├─ benchmark/                # (planned) labelled OSS repos + scoring
└─ demo/chaicart/            # (planned) deliberately vulnerable demo store
```

## Quick start

```bash
# Prerequisites: Node.js 22.12+ and the pinned pnpm version
git clone https://github.com/loksai-codes/Pravah-.git
cd Pravah-
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm dev
```

The dashboard scaffold runs at [http://localhost:3000](http://localhost:3000).
ChaiCart has its own install, SQLite setup and development server. See the [ChaiCart README](demo/chaicart/README.md).

Scan and check ChaiCart from the workspace root after building:

```sh
node packages/cli/dist/index.js scan demo/chaicart --out inventory.json
node packages/cli/dist/index.js check demo/chaicart --format html --out report.html
```

See the [CLI README](packages/cli/README.md) for report formats and optional model classification, and the [scanner README](packages/scanner/README.md) for the inventory fields.

Use `pravah fix <repoPath> --check PV-01` to prepare a verified local fix branch for a standalone Git repository. See the [fixer README](packages/fixer/README.md) for configuration, offline verification, and the ChaiCart demonstration.

| Step | Status |
| --- | --- |
| Create a GitHub App (`contents: read & write`, `pull_requests: write`, `checks: write`) | TODO |
| Store hosted secrets in Amplify and the separate capped worker key in GitHub Actions | See [DEPLOY.md](docs/DEPLOY.md) |
| `cdk deploy` to staging via the CI OIDC role | TODO |
| Run a scan against `demo/chaicart` | TODO |

## Built with Codex: the lifecycle

Every stage leaves a dated artifact in the repo and an entry in the [Evidence Pack](evidence/README.md).

| # | Stage | Days | Doc | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Understand | 1–3 | [PROBLEM.md](docs/PROBLEM.md) | [entries](evidence/stage-index.md) |
| 2 | Specify | 4 | [SPEC.md](docs/SPEC.md) | [entries](evidence/stage-index.md) |
| 3 | Plan | 5 | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [THREATS.md](docs/THREATS.md) | [entries](evidence/stage-index.md) |
| 4 | Build | 6–18 | [AGENTS.md](AGENTS.md) | [entries](evidence/stage-index.md) |
| 5 | Test | 19–21 | [SPEC.md](docs/SPEC.md) | [entries](evidence/stage-index.md) |
| 6 | Review | 22 | [REVIEW.md](docs/REVIEW.md) | [entries](evidence/stage-index.md) |
| 7 | Deploy | 23–25 | [COSTS.md](docs/COSTS.md) | [entries](evidence/stage-index.md) |
| 8 | Automate | 26–28 | [ROADMAP.md](docs/ROADMAP.md) | [entries](evidence/stage-index.md) |

The full plan is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Model and reasoning-effort discipline

Cheap, fast models do the high-volume labelling. The strongest coding model at higher effort handles fixes to security-sensitive code. **No model grades its own work:** the verifier is a re-scan plus CI.

| Task | Model tier | Effort |
| --- | --- | --- |
| Field classifier | Small, fast | low |
| Ambiguity resolver | Frontier | medium |
| Report writer | Frontier | medium |
| Fix agent: log redaction | Frontier coding | medium |
| Fix agent: export / erase endpoints | Frontier coding | high |
| Fix agent: consent record | Frontier coding | high |
| Verifier | None (deterministic) | — |
| PR guardrail | None (small model only to explain a failure) | low |

The exact model and effort for every run are recorded in [evidence/](evidence/stage-index.md). The full policy is in [AGENTS.md](AGENTS.md#model-and-reasoning-effort-policy).

## Roadmap

- [ ] Stage 1 Understand: CTO interviews, labelled benchmark
- [ ] Stage 2 Specify: PV-01..PV-08 acceptance criteria and fixtures
- [ ] Stage 3 Plan: architecture, threat model, CDK skeleton
- [ ] Stage 4 Build: scanner, classifier, graph, checks, fix agents, verifier, dashboard, ChaiCart
- [ ] Stage 5 Test: unit, E2E, scanner extractor tests, prompt-injection tests
- [ ] Stage 6 Review: independent security review
- [ ] Stage 7 Deploy: `v1.0.0` on Amplify
- [ ] Stage 8 Automate: guardrail Action, nightly re-scan, review automation

**Targets:** precision ≥ 0.85 and recall ≥ 0.75 on the benchmark; ≥ 70% of fix PRs green on first run; scan under 2 minutes for a 50k-line repo.

## Security and privacy

Pravah handles other companies' source code, so it holds itself to a higher bar than the apps it scans. The full threat model is in [docs/THREATS.md](docs/THREATS.md).

- **GitHub App:** `contents: read & write`, `pull_requests: write`, and `checks: write`. Installation tokens are short-lived and scoped to one repo. Contents write is used only to push `pravah/fix-*` branches. A repository ruleset blocks default-branch pushes, and branch protection requires review before merge. [ADR 0003](docs/adr/0003-github-app-permissions.md)
- **Ephemeral code:** the demo runner deletes its public ChaiCart checkout after the job and returns structured evidence metadata.
- **Data location:** the app and database are hosted in Sydney, Australia. GitHub-hosted demo processing occurs outside India. Only explicitly enabled AI mode sends fix context to OpenAI.
- **Encryption:** TLS everywhere; RDS and S3 encrypted with KMS; no public S3 access.
- **Secrets:** Amplify environment secrets and a separate spend-capped GitHub Actions model key. Keep both out of source, browser bundles, and logs.
- **Prompt-injection defence:** repo content is data, never instructions; fixtures in CI; secrets scrubbed before model calls.
- **Agents never merge:** fix agents push only to `pravah/fix-*` branches; a human merges.
- **Dogfooding:** Pravah runs on its own repo.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Not legal advice

> [!IMPORTANT]
> Pravah produces **engineering readiness evidence**. It is **not legal advice** and does not certify compliance with the DPDP Act, the DPDP Rules or any other law. Check-to-duty mappings are pending lawyer review. Consult a qualified lawyer for legal questions.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md), and follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

Copyright © 2026 Loksai Palyam. [MIT License](LICENSE)

## Acknowledgements

Built for the **GeeksforGeeks × OpenAI "Build with Codex"** challenge ([rules](https://www.geeksforgeeks.org/build-with-codex-access-code)).
