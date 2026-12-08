# Specification

> Stage 2: Specify. Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Check details: [CHECKS.md](CHECKS.md).

The local scanner targets TypeScript with Next.js or Express and Prisma. It evaluates eight checks and supports deterministic fixes for PV-01 through PV-04 on supported patterns. The hosted integration is restricted to public ChaiCart. The PR guardrail is planned for Milestone 7.

**Global rules that apply to every feature:**

- No output may say a company is "compliant" or give a legal opinion.
- Every report carries "Not legal advice". Full check states and scanned file scope are available in the local CLI report. Full hosted scope remains an acceptance target.
- No code is merged without a human.

---

## Features

### F1. GitHub sign-in and GitHub App install

**As a** CTO, **I want to** sign in with GitHub and install Pravah on one repo, **so that** Pravah can read it without me sharing credentials.

- **Given** I am signed out, **when** I click *Sign in with GitHub*, **then** I authenticate via Auth.js GitHub OAuth and land on my dashboard.
- **Given** I am signed in, **when** I install the Pravah GitHub App on a repo, **then** the app requests only `contents: read & write`, `pull_requests: write`, and `checks: write`, and the repo appears in my list. [ADR 0003](adr/0003-github-app-permissions.md)
- **Given** a GitHub webhook arrives, **when** its HMAC signature is invalid, **then** the API rejects it and writes no data.

### F2. Repo scan with progress and history

**As a** CTO, **I want to** start a scan and see its progress, **so that** I know when results are ready.

- **Given** the allowlisted public repo, **when** I click *Scan* in hosted mode, **then** a queued `Scan` row is created and a GitHub Actions job is dispatched by ID.
- The dashboard shows job status, saved scan history and readiness. Per-stage progress is a roadmap item.
- **Given** a scan job, **when** it ends (success or failure), **then** the cloned code is deleted from the worker's ephemeral storage.
- **Given** a 50k-line repo, **when** it is scanned, **then** the scan finishes in under 2 minutes (target).

### F3. Personal-data inventory

**As a** CTO, **I want** a list of every personal field with evidence, **so that** I know what we hold.

- The local CLI exports the extracted inventory with source evidence. The following dashboard review queue and benchmark criteria are planned.
- **Given** a label with low confidence, **when** classification finishes, **then** the field appears in a review queue.
- **Given** a field in the review queue, **when** I confirm or change its label, **then** `confirmedBy` is recorded and an `AuditLog` row is written.
- **Given** the benchmark, **when** the classifier runs, **then** the day-12 Build-stage gate is precision ≥ 0.80. The final demo targets are precision ≥ 0.85 and recall ≥ 0.75.

### F4. Flow map view

**As a** CTO, **I want to** see personal data flow from sources to stores to sinks, **so that** I can spot leaks.

- **Given** a completed scan, **when** I open the flow map, **then** I see nodes for sources (forms, APIs), stores (tables) and sinks (logs, analytics, payment and email processors, exports), with edges from `FlowEdge`.
- Finding evidence includes links to the source file and line. Interactive edge evidence is an acceptance target.

### F5. DPDP readiness report

The dashboard exports HTML and JSON. The CLI also renders Markdown and includes full check states, scanned files and human-review items. PDF export is planned.

- **Given** a completed scan, **when** I open the report, **then** each finding shows its check ID, the related DPDP duty, file, line and status.
- **Given** any report, **when** it is rendered, **then** it shows "Not legal advice" and avoids compliance claims.

### F6. One-click fix PRs

**As a** CTO, **I want to** click *Fix* on a code-fixable finding, **so that** a tested PR opens for me to review.

- Each **Fix** click queues one supported finding for the allowlisted public ChaiCart repository. Verified changes can publish as a draft PR with a **Pravah verifier** check.
- Hosted publication rechecks the requesting user’s current GitHub role. It uses contents write only for a reserved `pravah/fix-*` branch. Repository-level approval and required-check enforcement remain open.
- Deterministic transforms are the default. The verifier uses the Codex workspace-write sandbox with command networking disabled. Optional AI fixes use `codex exec`.
- **Given** a fix agent, **when** it runs out of its time or token budget, **then** the job fails cleanly and records why.
- **Given** a finding for PV-05, PV-06 or PV-07, **when** I view it, **then** no *Fix* button is shown and the finding is flagged for human action. PV-08 offers a template only.

The local CLI invokes the agent on an isolated Git worktree for PV-01 through PV-04 and records each attempt as a JSON line. It retains a local branch when target typecheck and tests pass, the re-scan closes the target finding, and no new findings appear.

### F7. Re-scan verification and before/after score

**As a** CTO, **I want** each fix to be verified, **so that** I only review PRs that actually work.

- Typecheck and target tests must pass, and a clean re-scan must close the finding without introducing new ones. The hosted verifier check records those results. Independent target-repository CI remains open.
- The local ChaiCart script prints before and after scores. The dashboard shows the score from the original scan and links to published fixes.

### F8. PR guardrail GitHub Action (planned for Milestone 7)

**As a** CTO, **I want** a CI check on every PR, **so that** new privacy regressions are blocked.

- **Given** a PR, **when** the Action runs, **then** it posts a "privacy diff" comment.
- **Given** a PR that sends new personal data to a sink with no classification or protection, **when** the Action runs, **then** the check fails with a one-line explanation.
- **Given** a PR with no new personal-data flows, **when** the Action runs, **then** the check passes.

---

## Checks: acceptance criteria

The legal duty names come from the project doc and must be confirmed by a lawyer (see [CHECKS.md](CHECKS.md)). Each check needs at least one positive fixture and one negative fixture in `packages/checks`.

The local CLI evaluates these checks against the static flow graph and inventory evidence. Reports list open, closed and inapplicable checks. Readiness is the number of closed checks divided by the number of applicable checks. JSON, Markdown and printable HTML include the observations and items requiring human review.

### PV-01: PII in plaintext logs

- **Given** a logger call (for example Winston) that receives a classified personal field, **when** checks run, **then** PV-01 reports a finding with file and line.
- **Given** the same call wrapped by redaction middleware, **when** checks run, **then** no PV-01 finding is reported.
- **Given** a PV-01 finding, **when** the fix agent runs, **then** it adds redaction middleware and a test proving the field is redacted.

### PV-02: No erasure path

- **Given** a user-linked table with no delete or anonymise route, **when** checks run, **then** PV-02 reports a finding.
- **Given** an authenticated route that deletes or anonymises the user's rows, **when** checks run, **then** no PV-02 finding is reported.
- **Given** a PV-02 finding, **when** the fix agent runs (high effort), **then** it adds an authenticated erase endpoint with tests, including a test that one user cannot erase another user's data.

### PV-03: No data-access export

- **Given** no route that returns a user's own data, **when** checks run, **then** PV-03 reports a finding.
- **Given** an authenticated export route that covers the user-linked tables, **when** checks run, **then** no PV-03 finding is reported.
- **Given** a PV-03 finding, **when** the fix agent runs (high effort), **then** it adds an authenticated export endpoint with tests, including a cross-user access test.

### PV-04: Collection without consent record

- **Given** a form or API that stores personal data with no consent or purpose record, **when** checks run, **then** PV-04 reports a finding.
- **Given** the store path writes a consent/purpose record, **when** checks run, **then** no PV-04 finding is reported.
- **Given** a PV-04 finding, **when** the fix agent runs (high effort), **then** it adds a consent table (Prisma migration) and middleware with tests.

### PV-05: Third-party processors receive PII

- **Given** an analytics, email or payment SDK call that carries a personal field, **when** checks run, **then** PV-05 reports a finding that names the processor.
- **Given** an SDK call with no personal fields, **when** checks run, **then** no PV-05 finding is reported.
- **Given** a PV-05 finding, **then** it is listed in the report and no fix is offered.

### PV-06: Child data without parental consent

- **Given** an age or DOB field with no guardian-consent flow, **when** checks run, **then** PV-06 reports a finding.
- **Given** a guardian-consent flow linked to the age/DOB field, **when** checks run, **then** no PV-06 finding is reported.
- **Given** a PV-06 finding, **then** it is flagged for human action and no fix is offered.

### PV-07: No log retention setting

- **Given** no retention config for access logs in the repo, **when** checks run, **then** PV-07 reports a finding.
- **Given** a retention setting, **when** checks run, **then** no PV-07 finding is reported.
- **Given** a PV-07 finding, **then** it is flagged and no fix is offered.

### PV-08: No breach runbook

- **Given** no incident or breach procedure document in the repo, **when** checks run, **then** PV-08 reports a finding.
- **Given** such a document exists, **when** checks run, **then** no PV-08 finding is reported.
- **Given** a PV-08 finding, **then** Pravah offers a runbook template only and says the content needs human and legal review.

---

## Non-functional requirements

Hosted web runtime secrets live in Amplify and worker secrets live in GitHub demo environments. The security model also includes least-privilege access and prompt-injection fixtures in CI. The target is at least 70% of fix PRs green on the first run. [Threat model](THREATS.md) · [Architecture](ARCHITECTURE.md)
