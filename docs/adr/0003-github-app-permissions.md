# ADR 0003 — GitHub App permissions

- **Status** — Accepted
- **Date** — 2026-12-05
- **Deciders** — Project maintainer

## Context and problem statement

Pravah reads repository contents, publishes tested fix branches, opens pull requests, and reports checks. Publishing a fix branch requires contents write.

## Decision drivers

- Publish fix branches through the GitHub App.
- Keep installation tokens short-lived and scoped to one repository.
- Require human review before fixes reach the default branch.

## Considered options

1. Contents read access for the app, with fix branches published separately.
2. Contents read and write access for the app, with repository controls and a restricted fix branch namespace.

## Decision outcome

Use option 2. Grant `contents: read & write`, `pull_requests: write`, and `checks: write`. Pravah uses contents write only for pushes to `pravah/fix-*` branches. The intended repository settings block default-branch pushes and require human review before merge. Enforcement is tracked in the evaluation. [Evaluation](../EVALUATION.md#resolved)

### Consequences

- The app can publish fixes and their tests for review.
- The app must verify the target branch matches `pravah/fix-*` before publishing.
- The branch prefix is enforced by Pravah's publishing workflow. A compromised installation token could still affect other unprotected branches within the installation's repository. [Threat model](../THREATS.md)
