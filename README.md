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
> Pravah is in early development. The reproducible demo scans and fixes the local ChaiCart fixture. The hosted preview is limited to one allowlisted public ChaiCart repository. [Demo walkthrough](docs/DEMO.md)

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

Pravah statically traces supported personal-data flows in TypeScript repositories using Next.js or Express with Prisma. It produces an inventory, a source → store → sink map, and an engineering readiness report. It can prepare local tested branches for four supported findings. The hosted integration is scoped to public ChaiCart, with the dashboard and database in Sydney (`ap-southeast-2`).

## Why now

India's DPDP Rules were notified in **November 2025** with an **18-month phased timeline**. Penalties reach ₹250 crore for failed security safeguards ([PIB backgrounder](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)).

## How it works

```mermaid
flowchart LR
  A["Connect<br/>GitHub App"] --> B["Scan<br/>ts-morph"]
  B --> C["Classify<br/>deterministic rules"]
  C --> D["Map<br/>source → store → sink"]
  D --> E["Check<br/>PV-01..PV-08"]
  E --> F["Fix<br/>patch + tests"]
  F --> G["Verify<br/>typecheck, tests, re-scan"]
```

1. **Connect:** sign in with GitHub and install the Pravah GitHub App on one repo.
2. **Scan:** an ephemeral job clones the repo and extracts Prisma fields, routes, form handlers, logger calls, SDK calls and outbound HTTP.
3. **Classify** with deterministic rules. The CLI also supports explicit opt-in OpenAI classification.
4. **Map:** Pravah builds a flow graph from **sources** (forms, APIs) to **stores** (tables) to **sinks** (logs, analytics, payment and email processors, exports).
5. **Check:** a rule engine runs eight DPDP-related checks. Each finding cites the related duty, plus the file and line.
6. **Fix:** Pravah generates a deterministic patch and tests for supported findings on a `pravah/fix-*` branch.
7. **Verify** with target typecheck, tests and a clean re-scan. Hosted publication creates a draft PR and a **Pravah verifier** check after verification. Independent target CI remains open. [Evaluation](docs/EVALUATION.md#resolved)

**What Pravah will never do:** declare a company "compliant", give legal opinions, or merge code without a human.

## Features

| | Feature |
| --- | --- |
| ▸ | GitHub sign-in and GitHub App install |
| ▸ | Repo scan with progress and history |
| ▸ | Personal-data inventory with file/line evidence and confidence |
| ▸ | Flow map view (source → store → sink) |
| ▸ | Dashboard HTML and JSON reports, with additional Markdown output in the CLI |
| ▸ | Local verified fix branches for PV-01 through PV-04 |
| ▸ | Before and after scores in the local ChaiCart verifier |

The PR guardrail Action is **Milestone 7**. PDF export, the labelled benchmark and a dashboard review queue remain planned.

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

The Sydney preview uses **AWS Amplify Gen 3 Basic** for the Next.js dashboard, webhook, API routes and managed PostgreSQL. The organization permits Amplify only in Sydney. The hosted integration dispatches jobs for one allowlisted public ChaiCart repository to GitHub Actions runners outside India. A live sign-in through verified PR smoke test is pending. Mumbai hosting and a Fargate worker for private repositories remain roadmap items. [Preview landing page](https://preview-xe66--pravah.amplify.app/) · [Deployment instructions](docs/DEPLOY.md) · [Architecture](docs/ARCHITECTURE.md)

Scans and supported PV-01 through PV-04 fixes run without model credentials by default. Model usage requires explicit configuration.

## Tech stack

| Area | Choice |
| --- | --- |
| Language | TypeScript (Node.js 22.12+ for the dashboard and managed database adapter) |
| Frontend | Next.js (App Router), Tailwind, React Flow |
| Auth | Auth.js with GitHub OAuth |
| Code analysis | ts-morph (TypeScript compiler API), Prisma DMMF parser |
| Fixes | Deterministic ts-morph transforms, offline Codex sandbox, optional OpenAI via `codex exec` |
| GitHub | GitHub App via Octokit; GitHub Actions |
| Data | Amplify managed PostgreSQL and Prisma ORM; ChaiCart uses SQLite |
| Testing | Vitest, Playwright, scanner extractor tests, prompt-injection fixtures |
| Hosting and jobs | AWS Amplify Gen 3 Basic, Docker Compose for local Postgres, GitHub Actions for demo jobs |
| Monitoring | Amplify and GitHub Actions logs |

## Repository structure

The Action and infrastructure placeholders are identified below.

```
pravah/
├─ AGENTS.md                 # rules Codex follows in this repo
├─ .agents/skills/           # reusable Codex skills
├─ docs/                     # problem, spec, architecture, threats, checks, ADRs
├─ evidence/                 # Codex Evidence Pack: one entry per Codex task
├─ apps/
│  ├─ web/                   # Next.js dashboard and API routes on Amplify
│  └─ api/                   # Shared GitHub and worker protocol helpers
├─ packages/
│  ├─ scanner/               # ts-morph extractors
│  ├─ classifier/            # Rule-based field labels and optional OpenAI
│  ├─ graph/                 # source → store → sink flow graph
│  ├─ checks/                # PV-01..PV-08 as YAML + evaluators
│  ├─ fixer/                 # deterministic fixes and optional Codex agents
│  ├─ verifier/              # local typecheck, tests and re-scan
│  └─ db/                    # Prisma schema and migrations
├─ worker/                   # Local and hosted demo job runners
├─ action/                   # Placeholder for the Milestone 7 PR guardrail
├─ infra/                    # Placeholder for planned AWS CDK stacks
└─ demo/chaicart/            # Demo store with eight planted gaps
```

## Quick start

```bash
# Prerequisites: Node.js 22.12+ and Corepack
git clone https://github.com/loksai-codes/Pravah-.git
cd Pravah-
corepack enable
pnpm --version
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

Corepack selects the version in `package.json`. To use the local dashboard, configure GitHub OAuth, start local PostgreSQL, apply migrations and start the web app at [http://localhost:3000](http://localhost:3000). ChaiCart has a separate install and SQLite setup. [Dashboard setup](docs/GITHUB_APP_SETUP.md#run-locally) · [ChaiCart setup](demo/chaicart/README.md)

Scan and check ChaiCart from the workspace root after building:

```sh
node packages/cli/dist/index.js scan demo/chaicart --out inventory.json
node packages/cli/dist/index.js check demo/chaicart --format html --out report.html
```

See the [CLI README](packages/cli/README.md) for report formats and optional model classification, and the [scanner README](packages/scanner/README.md) for the inventory fields.

Use `node packages/cli/dist/index.js fix <repoPath> --check PV-01` to prepare a verified local fix branch for a standalone Git repository. [Fixer setup](packages/fixer/README.md) · [Recorded ChaiCart run](docs/DEMO.md)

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

The table describes the model and effort policy for optional or planned model-assisted work. Verification uses deterministic typecheck, target tests and a re-scan.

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

The Evidence Pack lists the Codex surface, model and effort where session metadata or maintainer notes establish them. [Evidence index](evidence/stage-index.md) · [Model policy](AGENTS.md#model-and-reasoning-effort-policy)

## Roadmap

- [ ] Stage 1 Understand: CTO interviews, labelled benchmark
- [ ] Stage 2 Specify: PV-01..PV-08 acceptance criteria and fixtures
- [ ] Stage 3 Plan: architecture, threat model, CDK skeleton
- [ ] Stage 4 Build: scanner, classifier, graph, checks, fix agents, verifier, dashboard, ChaiCart
- [ ] Stage 5 Test: unit, E2E, scanner extractor tests, prompt-injection tests
- [ ] Stage 6 Review: independent security review
- [ ] Stage 7 Deploy: `v1.0.0` on Amplify
- [ ] Stage 8 Automate: Milestone 7 guardrail Action, nightly re-scan, review automation

**Targets:** precision ≥ 0.85 and recall ≥ 0.75 on the benchmark; ≥ 70% of fix PRs green on first run; scan under 2 minutes for a 50k-line repo.

## Security and privacy

Pravah handles other companies' source code, so it holds itself to a higher bar than the apps it scans. The full threat model is in [docs/THREATS.md](docs/THREATS.md).

- **GitHub App.** Installation tokens are short-lived and scoped to one repo. Contents write is used only to push `pravah/fix-*` branches. Approval and required-check enforcement on the two repositories remains open. [ADR 0003](docs/adr/0003-github-app-permissions.md) · [Evaluation](docs/EVALUATION.md#resolved)
- **Ephemeral code:** the demo runner deletes its public ChaiCart checkout after the job and returns structured evidence metadata.
- **Data location:** the app and database are hosted in Sydney, Australia. GitHub-hosted demo processing occurs outside India. Only explicitly enabled AI mode sends fix context to OpenAI.
- **Encryption.** The hosted preview uses HTTPS.
- **Secrets:** Amplify environment secrets and a separate spend-capped GitHub Actions model key. Keep both out of source, browser bundles, and logs.
- **Prompt-injection defence:** repo content is data, never instructions; fixtures in CI; secrets scrubbed before model calls.
- **Agents never merge:** fix agents push only to `pravah/fix-*` branches; a human merges.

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
