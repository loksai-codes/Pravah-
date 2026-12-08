# Specification

> Stage 2: Specify. Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Check details: [CHECKS.md](CHECKS.md).

**MVP scope:** TypeScript repos using Next.js or Express with Prisma. The MVP has eight checks, three fix agents and one CI guardrail.

**Global rules that apply to every feature:**

- No output may say a company is "compliant" or give a legal opinion.
- Every report states which checks ran and on which files, and carries "Not legal advice".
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

- **Given** a connected repo, **when** I click *Scan*, **then** a `Scan` row is created with status `queued` and a job is placed on SQS.
- **Given** a running scan, **when** I view the repo page, **then** I see the current stage (clone, scan, classify, map, check).
- **Given** a scan has finished, **when** I view history, **then** I see each past scan with commit SHA, start and finish times, and score.
- **Given** a scan job, **when** it ends (success or failure), **then** the cloned code is deleted from the worker's ephemeral storage.
- **Given** a 50k-line repo, **when** it is scanned, **then** the scan finishes in under 2 minutes (target).

### F3. Personal-data inventory

**As a** CTO, **I want** a list of every personal field with evidence, **so that** I know what we hold.

- **Given** a completed scan, **when** I open the inventory, **then** each `DataField` shows model, field, category (contact, government ID, financial, location, health, age/child), confidence, and file/line evidence.
- **Given** a label with low confidence, **when** classification finishes, **then** the field appears in a review queue.
- **Given** a field in the review queue, **when** I confirm or change its label, **then** `confirmedBy` is recorded and an `AuditLog` row is written.
- **Given** the benchmark, **when** the classifier runs, **then** the day-12 Build-stage gate is precision ≥ 0.80. The final demo targets are precision ≥ 0.85 and recall ≥ 0.75.

### F4. Flow map view

**As a** CTO, **I want to** see personal data flow from sources to stores to sinks, **so that** I can spot leaks.

- **Given** a completed scan, **when** I open the flow map, **then** I see nodes for sources (forms, APIs), stores (tables) and sinks (logs, analytics, payment and email processors, exports), with edges from `FlowEdge`.
- **Given** an edge, **when** I click it, **then** I see the file and line that create it.

### F5. DPDP readiness report

**As a** CTO, **I want** a readiness report as a web page and a PDF, **so that** I can share progress.

- **Given** a completed scan, **when** I open the report, **then** each finding shows its check ID, the related DPDP duty, file, line and status.
- **Given** the report, **when** I export it, **then** a PDF is stored in S3 (deleted after 30 days by a lifecycle rule) and downloaded.
- **Given** any report, **when** it is rendered, **then** it lists the checks that ran and the files scanned, shows "Not legal advice", and contains no "compliant" claim.

### F6. One-click fix PRs

**As a** CTO, **I want to** click *Fix* on a code-fixable finding, **so that** a tested PR opens for me to review.

- **Given** a supported finding for PV-01, PV-02, PV-03 or PV-04, **when** I click *Fix*, **then** Pravah generates code and tests on a new `pravah/fix-*` branch and opens a PR after verification.
- **Given** a fix job, **when** it publishes a branch, **then** it uses contents write only for `pravah/fix-*`. The repository ruleset blocks pushes to the default branch, and branch protection requires review before merge.
- **Given** a fix agent, **when** it runs, **then** it runs `codex exec` in sandboxed workspace-write mode with network disabled for its commands, and holds only a short-lived installation token for one repo.
- **Given** a fix agent, **when** it runs out of its time or token budget, **then** the job fails cleanly and records why.
- **Given** a finding for PV-05, PV-06 or PV-07, **when** I view it, **then** no *Fix* button is shown and the finding is flagged for human action. PV-08 offers a template only.

The local CLI invokes the agent on an isolated Git worktree for PV-01 through PV-04 and records each attempt as a JSON line. It retains a local branch when target typecheck and tests pass, the re-scan closes the target finding, and no new findings appear.

### F7. Re-scan verification and before/after score

**As a** CTO, **I want** each fix to be verified, **so that** I only review PRs that actually work.

- **Given** a fix PR, **when** CI finishes, **then** the verifier re-scans the branch.
- **Given** the re-scan closes the finding **and** CI passes, **when** verification ends, **then** `FixAttempt.verified = true` and the PR stays open for human review.
- **Given** the finding is still open **or** CI fails, **when** verification ends, **then** the PR is closed with the reason in a comment.
- **Given** verified fixes, **when** I view the repo, **then** I see the score before and after.

### F8. PR guardrail GitHub Action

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
