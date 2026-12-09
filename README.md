<div align="center">

# Pravah

### See where your users’ data flows — and fix it before it leaks.

**Code-linked privacy engineering for Indian startups.** Scan supported TypeScript apps, map personal-data flows, review DPDP-related findings, and prepare fixes that are tested before a human reviews the pull request.

[![Status: early access](https://img.shields.io/badge/status-early%20access-2E7D74)](docs/DEMO.md)
[![Node.js 20.19+](https://img.shields.io/badge/Node.js-20.19%2B-14232A?logo=nodedotjs)](https://nodejs.org/)
[![pnpm 10.34.5](https://img.shields.io/badge/pnpm-10.34.5-F69220?logo=pnpm&logoColor=white)](package.json)
[![Built with Codex](https://img.shields.io/badge/built%20with-Codex-412991?logo=openai&logoColor=white)](evidence/README.md)

[Product tour](docs/DEMO.md) · [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/THREATS.md) · [Local setup](#-run-it-locally)

</div>

> [!IMPORTANT]
> Pravah creates **engineering readiness evidence**. It is **not legal advice**, does not determine whether an organization complies with the DPDP Act or Rules, and is not a compliance certificate. Check mappings need legal review.

---

## At a glance

Pravah is a developer tool for teams that need a code-level view of personal data: where it enters an application, where it is stored, and which logs or third-party services receive it. It scans **supported TypeScript repositories using Next.js or Express and Prisma**, then connects code evidence to eight checks (`PV-01`–`PV-08`).

The local ChaiCart demo exercises the workflow end to end. The hosted preview is currently restricted to **one allowlisted public ChaiCart repository**. It is an early product, not a general-purpose scanner or hosted private-repository service.

<div align="center">

![Pravah scan dashboard in light mode](docs/screenshots/scan-light-desktop.png)

*A scan brings readiness, check coverage, a bounded data-flow view, and code evidence together.*

</div>

## How the workflow runs

```mermaid
flowchart LR
  A[Connect GitHub repo] --> B[Scan supported TypeScript]
  B --> C[Classify fields]
  C --> D[Map sources → stores → sinks]
  D --> E[Run PV-01 … PV-08]
  E --> F{Supported fix?}
  F -->|Yes| G[Generate isolated candidate]
  G --> H[Typecheck, tests, re-scan]
  H --> I[Independent behavior checks for PV-02 … PV-04]
  I --> J[Draft pull request]
  J --> K[Human review and merge]
  F -->|No| L[Show finding and code evidence]
```

1. **Connect.** Sign in with GitHub and grant the Pravah GitHub App access to a repository. Hosted onboarding is limited to the public ChaiCart demo.
2. **Scan.** Static extractors inspect supported TypeScript and Prisma shapes. They collect metadata and bounded evidence; the product does not execute the scanned application.
3. **Map and check.** Review sources, stores, processor and logging sinks, the checks that ran, file locations, unsupported coverage, and scan limitations.
4. **Fix when supported.** A fix starts from the scanned commit and prepares a separate `pravah/fix-*` branch. PV-01 through PV-04 have supported deterministic fixes; other findings remain review items.
5. **Verify before publication.** Typecheck, target tests, a clean re-scan, and for PV-02 through PV-04 independent behavior checks must pass before the fix can be marked verified. When the extra safety checks cannot pass, the candidate is published as a draft marked **needs human review**, with the reason.
6. **Review and merge.** Pravah opens a pull request; a person decides whether to merge. Pravah does not merge fixes.

The hosted path queues jobs through GitHub Actions. It reports clear outcomes for queued, running, verified, failed, stale, quota-limited, and interrupted work. If an eligible run is interrupted after publication begins, use **Recover fix** to reconcile the existing branch, check, or pull request; use **Fix** to start a new attempt when the previous one failed before publication or the finding is still open.

## Checks and fix support

| Check | What it looks for | Current action |
| --- | --- | --- |
| **PV-01** | Personal fields passed to loggers | Deterministic redaction fix for supported patterns |
| **PV-02** | Missing user-bound erasure path | Deterministic endpoint; requires independent user-isolation behavior checks |
| **PV-03** | Missing user-bound data export | Deterministic endpoint; requires independent user-isolation behavior checks |
| **PV-04** | Collection without a consent or purpose record | Deterministic consent record; requires independent behavior checks |
| **PV-05** | Personal fields sent to known third-party processors | Flag for review; recognition is limited to configured SDKs and supported code shapes |
| **PV-06** | Child or age data without an identified parental-consent flow | Flag for review |
| **PV-07** | Missing log-retention configuration | Flag for review |
| **PV-08** | Missing incident or breach runbook | Report a template recommendation |

The report shows which checks ran and whether coverage is unknown or incomplete. For example, **processor flows through SDKs outside the known list may not be detected**. An absent finding does not prove that a codebase has no privacy risk. See the [check catalogue](docs/CHECKS.md) for detection scope and the [specification](docs/SPEC.md) for acceptance criteria.

### Bounded graphs and honest scores

Hosted scan results keep at most **300 flow edges** and **500 fields**, prioritizing evidence relevant to findings. The map opens on a finding-centered trace; a full map is available only when the graph is small and complete. A truncated graph is labelled, and missing edges are not presented as proof that a flow does not exist.

Readiness is an engineering summary of the checks and evidence available to that scan. Read it alongside its check results, unknown coverage, and limitations. **It is not a compliance certificate.**

## Run it locally

### Prerequisites

- Node.js **20.19 or newer** (use Node 22.12+ for the dashboard and managed Prisma runtime)
- Corepack and the pnpm version pinned in [`package.json`](package.json) (`10.34.5`)
- Docker, if you want the local PostgreSQL-backed dashboard and seeded browser tests

### Install and verify the workspace

```bash
git clone https://github.com/loksai-codes/Pravah-.git
cd Pravah-
corepack enable
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

### Scan the demo app

Build the workspace, then run the CLI from the repository root:

```bash
node packages/cli/dist/index.js scan demo/chaicart --out inventory.json
node packages/cli/dist/index.js check demo/chaicart --format json --out report.json
node packages/cli/dist/index.js check demo/chaicart --format html --out report.html
```

The CLI can also write Markdown reports. See the [CLI guide](packages/cli/README.md) for options, output formats, and explicitly opt-in classification. The [scanner guide](packages/scanner/README.md) describes extracted evidence.

### Run ChaiCart

```bash
cd demo/chaicart
pnpm install --frozen-lockfile
pnpm db:seed   # optional; creates fictional local data
pnpm dev
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001). ChaiCart uses a local SQLite database. Use fictional signup and checkout details only. See [demo setup](demo/chaicart/README.md) and the [planted issues](demo/chaicart/PLANTED_ISSUES.md).

### Prepare a local fix

From the workspace root, build first and pass a standalone Git repository path:

```bash
node packages/cli/dist/index.js fix demo/chaicart --check PV-01
```

The fixer creates a `pravah/fix-*` branch in the target repository, verifies the supported change, and leaves publication and merge to a human. Consult the [fixer guide](packages/fixer/README.md) for its sandbox requirements and supported patterns.

### Run the dashboard and browser tests

The dashboard needs a development database, GitHub App OAuth settings, and the environment listed in [GitHub App setup](docs/GITHUB_APP_SETUP.md). For the seeded UI tests, use a dedicated local test database, apply migrations and seed it, then install Chromium:

```bash
pnpm install --frozen-lockfile
docker compose up -d --wait
pnpm --filter @pravah/db migrate
pnpm --filter @pravah/db seed
pnpm --filter @pravah/web exec playwright install chromium
pnpm --filter @pravah/web exec playwright test
```

The browser tests use development-only seeded authentication and simulated fix completion. They do not perform a live GitHub OAuth or publication flow. See [local dashboard setup](docs/GITHUB_APP_SETUP.md#run-locally) for required variables and the complete configuration steps. **Never put credentials in the repository or browser-visible variables.**

## Hosted demo and deployment

The preview dashboard and managed PostgreSQL database run on **AWS Amplify Gen 3 in Sydney (`ap-southeast-2`)**. The organization currently restricts Amplify to Sydney. Hosted demo jobs run on GitHub-hosted runners outside India and are limited to the allowlisted public ChaiCart repository. This is not an India-resident processing path.

Deterministic hosted verification does not need the Codex CLI or model credentials. It prepares dependencies from the lockfile, then runs Prisma generation, typecheck, tests, and re-scan in a digest-pinned Node container with networking disabled, an unprivileged user, restricted mounts, and resource limits. AI fixes are opt-in and use a separate sandbox path.

For the current environment's setup, migration, secret, and rollback instructions, read [DEPLOY.md](docs/DEPLOY.md). Do not deploy from this README's local commands.

## Architecture at a glance

```mermaid
flowchart TB
  Dev[Developer] -->|OAuth and review| Web[Next.js dashboard<br/>Amplify Gen 3 · Sydney]
  Web --> DB[(Managed PostgreSQL<br/>Prisma)]
  GH[GitHub App and repository] <--> Web
  Web -->|authenticated job dispatch| Actions[GitHub Actions hosted worker]
  Actions -->|read source / publish candidate PR| GH
  Actions -->|bounded evidence and result| Web
  Actions --> Verify[Docker verification container<br/>network disabled]
  Verify -->|typecheck · tests · re-scan| Actions
  Web --> SSM[AWS Parameter Store<br/>GitHub App signing key]
```

The current deployment, trust boundaries, data model, and trade-offs are described in [ARCHITECTURE.md](docs/ARCHITECTURE.md) and the [ADRs](docs/adr/). The system stores repository and scan metadata, findings, bounded graph evidence, fix lifecycle data, and audit events. Review the [privacy page](apps/web/app/privacy/page.tsx) and [threat model](docs/THREATS.md) before connecting a repository.

## Project map

| Path | Responsibility |
| --- | --- |
| [`apps/web`](apps/web) | Next.js dashboard, user actions, reports, and hosted API routes |
| [`apps/api`](apps/api) | Shared GitHub, webhook, and worker protocol logic |
| [`packages/scanner`](packages/scanner) | Static TypeScript and Prisma extraction |
| [`packages/classifier`](packages/classifier) | Deterministic data-field labels and optional model classification |
| [`packages/graph`](packages/graph) | Source → store → sink graph construction |
| [`packages/checks`](packages/checks) | PV-01 through PV-08 metadata and evaluators |
| [`packages/fixer`](packages/fixer) | Deterministic transformations and optional AI fixer |
| [`packages/verifier`](packages/verifier) | Candidate verification and isolated container execution |
| [`packages/db`](packages/db) | Prisma schema, migrations, and database helpers |
| [`packages/cli`](packages/cli) | Local `scan`, `check`, and `fix` commands |
| [`worker`](worker) | Local and hosted job runners |
| [`demo/chaicart`](demo/chaicart) | Deliberately vulnerable Next.js demo application |
| [`docs`](docs) | Product specification, checks, architecture, security, and runbooks |
| [`evidence`](evidence) | Dated work records and lifecycle index |

## Engineering checks

Run the workspace checks before opening a pull request:

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @pravah/db check:migrations
```

The web Playwright suite requires a migrated, seeded PostgreSQL test database and Chromium. CI also exercises worker and hosted verification paths. See [AGENTS.md](AGENTS.md) for package commands, coding rules, security requirements, and contribution workflow.

## Scope and roadmap

**Supported today:** static analysis of selected TypeScript + Next.js/Express + Prisma shapes; eight rule-based checks; deterministic fixes for a bounded set of PV-01 through PV-04 patterns; local CLI workflow; hosted public ChaiCart demo.

**Not provided:** runtime traffic inspection, complete framework or SDK coverage, private-repository hosted service, legal advice, a compliance determination, or automatic merging. The PR guardrail, broader framework support, labelled accuracy benchmark, and general private-repo hosting are roadmap work. Product status and open decisions are tracked in the [project documentation](docs/PROJECT_DOCUMENTATION.md), [roadmap](docs/ROADMAP.md), and [open questions](docs/OPEN_QUESTIONS.md).

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), and the [Code of Conduct](CODE_OF_CONDUCT.md). Every new extractor, check, or fixer needs positive and negative fixtures. Database changes need matching forward migrations in both migration histories. Never include secrets, customer source files, or personal data in commits or evidence.

To report a vulnerability, follow [SECURITY.md](SECURITY.md).

Pravah is released under the [MIT License](LICENSE). Copyright © 2026 Loksai Palyam.

---

<div align="center">

**Pravah maps engineering evidence. Your team owns the decision.**

[Demo walkthrough](docs/DEMO.md) · [Check catalogue](docs/CHECKS.md) · [Threat model](docs/THREATS.md) · [License](LICENSE)

</div>
