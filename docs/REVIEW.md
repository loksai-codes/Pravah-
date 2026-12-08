# Review log

> Stage 6: Review (Day 22). Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md).

| # | Source | Finding | Severity | Resolution |
| --- | --- | --- | --- | --- |
| A | Independent Phase A Codex CLI review | An absent canonical URL could let production auth derive its origin from the request. | Medium | Require the configured HTTPS origin before Auth.js handles production auth. Independent follow-up confirmed fallback is blocked. [PR #6](https://github.com/loksai-codes/Pravah-/pull/6) |
| H03 | End-to-end evaluation | Cached GitHub repository roles could authorize fixes after write access was revoked. | High | Check the current GitHub role at queueing, before branch push and before check or PR publication. An observed revocation interrupts pending fixes. |
| H04 | npm audits | Workspace had two critical and 15 high advisories. The separate ChaiCart audit had four high advisories. | Critical / high | Both refreshed lockfiles report zero critical and high findings. The audit still reports moderate findings. |
| H06 | End-to-end evaluation | A lost worker response could leave a branch or pull request disconnected from its attempt. | High | Persist publication details before granting push access and reconcile the recorded commit, check and PR on retry. |
| M01 | End-to-end evaluation | The privacy notice omitted processors, retention and a visible contact when the email variable was absent. | Medium | Disclose locations, preview AI processing and actual retention behavior. A published maintainer contact is available when an email has yet to be configured. |
| B1 | Independent Phase B Codex CLI review | A mixed worker and web rollout could dispatch or mutate jobs under incompatible protocols. | High | Version workflow dispatch, claims, publication grants and results. Authenticate each ticket in the versioned namespace before accessing jobs. Document drain, cutover and rollback. |
| B2 | Independent Phase B Codex CLI review | A new enum value, expired results, long-lived push grants and overlapping retries could break rollback or recovery. | Medium | Preserve the job enums, enforce worker deadlines, wait for push-grant expiry before replacing an absent branch, and serialize publication with a durable lease and shared request deadline. Test the upgrade from `main`’s two migrations with existing records. |
| B3 | Independent Phase B Codex CLI review | A moved base or PR head and a permission downgrade between writes could invalidate publication. | High | Bind reservations to the scanned base, create drafts without a verification claim, and publish the check only for a matching head and base. Record mismatched drafts for operator review. The lease generation prevents finalization from overwriting a recorded revocation. |

The evaluation tracks the remaining governance, external CI and operational findings. A legal review of check wording remains open.
