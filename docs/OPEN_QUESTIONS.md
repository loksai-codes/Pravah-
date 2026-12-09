# Open questions

Things the project doc ([PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md)) leaves missing or unclear. Resolve each one, then record the answer here or in an ADR.

| # | Question | Where it matters | Status |
| --- | --- | --- | --- |
| 1 | What are the exact DPDP Act section and Rule numbers for each PV-01..PV-08 duty? The doc gives duty names only. | [CHECKS.md](CHECKS.md), reports | Open. Resolve in Understand (days 1–3) with lawyer input. |
| 2 | The AWS diagram in the project doc is embedded content ("11 components") that couldn't be read. Does the rebuilt diagram match it? | [ARCHITECTURE.md](ARCHITECTURE.md), README | Open |
| 3 | EventBridge is used for the nightly re-scan (Automate stage) but isn't in the services table. Add it via an ADR? | [ADR 0002](adr/0002-aws-serverless-in-ap-south-1.md), [COSTS.md](COSTS.md) | Open |
| 4 | The doc names the skill `add-check`; this repo uses `add-privacy-check`, as the setup brief asked. Keep `add-privacy-check`? | `.agents/skills/` | Open |
| 5 | Judging rubric weights (Lifecycle 30, Codex Capability 25, Model/Effort Discipline 20, Working Result 15, Problem/Originality 10) came from the setup brief. The doc confirms only 30 and 20. Confirm against the [challenge rules](https://www.geeksforgeeks.org/build-with-codex-access-code). | README, [evidence/README.md](../evidence/README.md) | Open |
| 6 | Which exact small and frontier models are available in the Codex workspace? Record them per run in the Evidence Pack. | [AGENTS.md](../AGENTS.md) | Open (by design) |
| 7 | What is the AWS Budget monthly amount? The doc says "a small monthly amount". | [COSTS.md](COSTS.md) | Open. Resolve in Understand (days 1–3). |
| 8 | Is there a spend cap for OpenAI API usage, and what are the per-agent time and token budgets? | `packages/fixer`, [THREATS.md](THREATS.md) | Open. Resolve in Understand (days 1–3). |
| 9 | What are the OpenAI data-control settings (retention, training opt-out) for the account used? The doc says "reviewed" but gives no specifics. | [THREATS.md](THREATS.md) | Open. Resolve in Understand (days 1–3). |
| 10 | What is the confidence threshold for sending a label to the review queue? | `packages/classifier`, [SPEC.md](SPEC.md) | Open |
| 11 | How is the readiness score calculated? | [SPEC.md](SPEC.md) F7 | Open |
| 12 | The demo shows PV-04 and an export fix. Must ChaiCart also lack a consent record and an export route? The doc lists only four planted gaps. | [DEMO.md](DEMO.md) | Open |
| 13 | What is the Python package mentioned in the doc ("only if a scanner needs it"), and is it needed? | `packages/scanner` | Open |
| 14 | Trademark and domain availability for "Pravah" | Launch | Open |
| 15 | Which repositories, revisions, and labeling guidelines should the benchmark use? | `benchmark/`, [ROADMAP.md](ROADMAP.md) | Open. Resolve in Understand (days 1–3). |
| 16 | Sentry is listed as "optional free plan". Use it or not? It would be a non-AWS data flow and could affect data residency. | [THREATS.md](THREATS.md) | Open |
| 17 | What counts as "protection" for the PR guardrail (redaction, classification, consent)? | `action/`, [SPEC.md](SPEC.md) F8 | Open |
| 18 | Where is Pravah's own privacy notice hosted, and what is the contact for rights requests? | [THREATS.md](THREATS.md), [SECURITY.md](../SECURITY.md) | The dashboard serves `/privacy`. Set `PRAVAH_PRIVACY_EMAIL` to a monitored address before launch. |
| 19 | How should a job recover after a worker is terminated mid-run? | [DEPLOY.md](DEPLOY.md) | Demo fix publication stores a branch, commit and base before issuing push access. **Recover fix** completes or reuses matching GitHub artifacts after interruption. A scheduled sweeper for abandoned jobs is open. |
| 20 | How quickly should changes in a GitHub user's repository access take effect? | [GITHUB_APP_SETUP.md](GITHUB_APP_SETUP.md) | Hosted fix requests check the user's current GitHub repository role at queueing, before push and before check or PR publication. Observed revocations interrupt outstanding attempts. Installation removal and suspension also revoke access via webhook. |
| 21 | Can the GitHub App add the "needs human review" label with `pull_requests: write` alone, or does creating a missing repository label need `issues: write`? | [ADR 0003](adr/0003-github-app-permissions.md), `apps/api/src/github.ts` | Open. Labelling is best effort. The draft state, PR body and neutral check carry the review state if labelling fails. Confirm on the demo repository. |
