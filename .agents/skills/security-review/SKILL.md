---
name: security-review
description: Use when reviewing a pull request in this repo for security and privacy issues (committed secrets, prompt-injection exposure, IAM scope, PII handling, GitHub token scope, data residency). Run it as a separate review run that did not write the code. Do not use it for general code style review or to review customer repos (that is Pravah's product, not this skill).
---

# Security review

Review stage policy: frontier model at **high** effort, in a run that did not write the code. Findings go in the PR as comments and in `docs/REVIEW.md` during the Review stage.

## Inputs

- PR number or diff
- `docs/THREATS.md` for the threat list

## Steps

1. Read `AGENTS.md` and `docs/THREATS.md`.
2. **Secrets:** search the diff for keys, tokens, `.env` files and private keys. Secrets must come from SSM Parameter Store and never appear in logs.
3. **Prompt injection:** any code that sends repo content to a model must wrap it in delimiters, include an ignore-instructions note and scrub secrets. Check that a prompt-injection fixture covers the change.
4. **Agent limits:** fix agents use sandboxed workspace-write mode, network disabled, `pravah/fix-*` branches only, a time and token budget, and no merge.
5. **IAM scope:** CDK roles must be least privilege with no wildcards without an ADR. Deploys go via OIDC. No new AWS service without an ADR.
6. **GitHub scope:** App permissions are `contents: read & write`, `pull_requests: write`, and `checks: write`. Verify that contents write is used only for `pravah/fix-*` pushes, the repository ruleset blocks default-branch pushes, and branch protection requires review before merge. Tokens are short-lived and scoped to one repo. Webhooks are HMAC-verified.
7. **PII handling:**
   - No whole customer files stored; only short snippets
   - Clones deleted at job end
   - No personal data in logs (Pravah must pass its own PV-01)
   - Documented data locations match the active deployment and external processors
   - Pravah's own user data stays minimal
8. **App security:** Zod validation on inputs, CSRF on state-changing routes, Auth.js session checks, rate limits.
9. **Supply chain:** new dependencies justified; GitHub Actions pinned to SHAs.
10. **Honesty:** no "compliant" wording or legal advice in UI, reports or PR text.
11. Post findings with severity (critical / high / medium / low) and a suggested fix.
12. Log evidence with `log-evidence`.

## Outputs

- Review comments on the PR
- Rows in `docs/REVIEW.md` (Review stage)

## Files touched

- `docs/REVIEW.md`
- `evidence/<date>-<slug>.md`, `evidence/stage-index.md`

## Done checklist

- [ ] All ten areas above checked
- [ ] Each finding has a severity and a suggested fix
- [ ] Reviewer run is independent of the author run
- [ ] Evidence entry written with model and effort (high)
