# Diagnose the hosted demo worker failure

| Field | Value |
| --- | --- |
| **date** | 2026-12-09 |
| **stage** | Build |
| **task** | Investigate the Sydney hosted scan failure, make worker failures diagnosable, and update the workflow action pins. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | The workflow emitted a generic exit message, so the diagnosis required correlating AWS and GitHub records and testing failure reporting without exposing job credentials. |
| **prompt** | Investigate the failed ChaiCart scan, identify any required configuration change, patch and test code where warranted, and pin the three requested actions to verified Node.js 24 releases. Leave the PR for approval. [Failed job](https://github.com/loksai-codes/Pravah-/actions/runs/48131638485/job/147709082379) |
| **outcome** | The maintainer reported the scan stayed queued. The matching time window had one preview 4xx and zero 5xx, but the request-level status was unavailable. The worker now reports its failure phase and HTTP status while suppressing response bodies and raw errors. Local worker lint, build, typecheck, and five tests passed. CI and the demo workflow use verified Node.js 24 action pins. |
| **retries** | The text binding format did not satisfy the initial probe, so the binding was verified from JSON deployment metadata. The GitHub CLI timestamp filter was moved to PowerShell after native argument quoting stripped quotes. The read-only database lookup returned AccessDeniedException. |
| **PR / commit** | [Implementation commit](https://github.com/loksai-codes/Pravah-/commit/05d47f289401e6db7f21eba1c227fd2d6c791eab) |
| **time spent** | Approximately 15 minutes of agent work through local verification. Maintainer time was not recorded. |

## Notes

Step 8 ran on protocol 2 after a successful workflow build. The job received
the expected preview URL and allowlisted ChaiCart repository. GitHub masked the
worker secret, and deployment `0vrzuftr0t` listed the corresponding sensitive
binding with scope `ALL`. Matching secret values and the original claim HTTP
status remain unverified. Preview access and firewall logs were disabled.
A local scan of the public ChaiCart checkout produced eight findings and
validated against the worker result schema.
