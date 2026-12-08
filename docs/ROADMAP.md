# Roadmap: 30-day build and Codex lifecycle

> Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Evidence: [../evidence/stage-index.md](../evidence/stage-index.md).

Each stage leaves a dated artifact in the repo and an entry in the Evidence Pack.

| Days | Stage | What the human does | What Codex does (model / effort) | Deliverable and evidence |
| --- | --- | --- | --- | --- |
| 1–3 | 1 Understand | Interview 8–10 startup CTOs and one privacy lawyer; set up AWS account, Budget alerts, MFA | Read 10 open-source Next.js/Prisma repos and propose personal-data fields for you to confirm (small / low) | [PROBLEM.md](PROBLEM.md) with quotes; labelled `benchmark/`; go/no-go note |
| 4 | 2 Specify | Finalise PV-01..PV-08 with legal references | Turn each check into acceptance criteria and test fixtures (frontier / medium) | [SPEC.md](SPEC.md), fixtures, spec PR |
| 5 | 3 Plan | Approve architecture and AWS design | Propose architecture, compare options, write threat model and CDK skeleton (frontier / high) | [ARCHITECTURE.md](ARCHITECTURE.md), [THREATS.md](THREATS.md), [adr/](adr/0002-aws-serverless-in-ap-south-1.md), [AGENTS.md](../AGENTS.md) v1 |
| 6–12 | 4 Build (core) | Review every PR; keep AGENTS.md current | Scanner, classifier, graph, checks, worker, CDK stacks, in parallel worktrees or cloud tasks; reusable skills (frontier / medium) | CLI that inventories the benchmark. Day-12 gate to continue: precision ≥ 0.80. |
| 13–18 | 4 Build (product) | Design the dashboard flow | Fix agents, verifier, Next.js dashboard, GitHub App, ChaiCart demo app (frontier / medium; high for erase and consent) | Working end-to-end scan → fix → verify on staging |
| 19–21 | 5 Test | Choose attack cases and coverage goals | Unit, integration, Playwright E2E, scanner extractor tests, prompt-injection tests (frontier / medium) | Green CI, coverage report, benchmark scores |
| 22 | 6 Review | Manual security pass; lawyer reviews check wording | Codex code review on every PR at high effort; a separate review run that did not write the code (frontier / high) | [REVIEW.md](REVIEW.md) with what was found and fixed |
| 23–25 | 7 Deploy | Approve production release; onboard 3 design partners | CDK deploy workflow, Dockerfile, migrations, rollback steps (small / low) | Live Amplify URL, tagged release `v1.0.0` |
| 26–28 | 8 Automate | Decide what runs unattended | Pravah PR guardrail Action; nightly re-scan schedule (EventBridge); Codex GitHub Action for reviews; release automation (frontier / medium) | Action runs on your own repo; automation logs |
| 29–30 | Package | Record the demo; self-score against the rubric | Draft README and Evidence Pack summary (small / low) | Demo video, Evidence Pack, submission form |

Include at least one task where effort was **lowered** to save time and one where it was **raised** after a failure.

## Checklist

- [ ] **1 Understand:** interviews done, AWS account + Budget + MFA, benchmark labelled, go/no-go
- [ ] **2 Specify:** PV-01..PV-08 acceptance criteria and fixtures merged
- [ ] **3 Plan:** architecture, threat model, ADRs, CDK skeleton, AGENTS.md v1
- [ ] **4 Build (core):** scanner, classifier, graph, checks, worker, CDK. Continue to product build after the day-12 benchmark precision gate of ≥ 0.80 is met.
- [ ] **4 Build (product):** fix agents, verifier, dashboard, GitHub App, ChaiCart; end-to-end on staging
- [ ] **5 Test:** green CI, coverage, benchmark scores, prompt-injection tests
- [ ] **6 Review:** REVIEW.md, lawyer review of check wording
- [ ] **7 Deploy:** live Amplify URL, `v1.0.0`
- [ ] **8 Automate:** guardrail on own repo, nightly re-scan, Codex review Action, release automation
- [ ] **Package:** demo video, Evidence Pack summary, submission

## Final demo targets

- Field-detection precision ≥ 0.85 and recall ≥ 0.75 on the benchmark
- ≥ 70% of fix PRs green on first run
- Scan under 2 minutes for a 50k-line repo
- An Evidence Pack entry for every Codex task

## Current CI and automation

GitHub CI runs on pull requests and pushes to `main`. It installs locked dependencies, runs lint, build, typecheck and unit tests, packages the Amplify app, and checks migration drift and the seeded Playwright flow. The judging health workflow runs an authenticated database probe on a schedule. Deployments are manual under the current Amplify configuration. [Deployment runbook](DEPLOY.md)

The PR guardrail Action is planned for **Milestone 7**. Nightly re-scans, automated Codex review comments and release automation remain planned.

## After the MVP (out of scope for now)

Languages other than TypeScript; Django, Spring, mobile apps; runtime or network-traffic scanning; consent-manager integration; full privacy-policy generation; GDPR and other countries' laws; billing and multi-tenant teams.
