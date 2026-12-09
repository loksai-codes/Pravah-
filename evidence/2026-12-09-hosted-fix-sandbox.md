# Diagnose the hosted PV-01 sandbox failure

| Field | Value |
| --- | --- |
| **date** | 2026-12-09 |
| **stage** | Test |
| **task** | Diagnose ChaiCart worker run #5 and trace the deterministic verifier dependency. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | medium |
| **why this model / effort** | Medium effort fits a bounded investigation across the workflow, fixer, verifier, and dashboard retry path. |
| **prompt** | Diagnose the failed preview PV-01 job and make Codex CLI installation AI-only while preserving deterministic verification. |
| **outcome** | npm installed the pinned version. The subsequent sandbox probe failed with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted` and the step exited 101. The deterministic verifier also invokes `codex sandbox`. An AI-only install requires another sandbox for hosted deterministic verification. |
| **retries** | One GitHub CLI retry after sandboxed config access was denied. Two additional filtered log reads after npm error filters found no match. The npm registry lookup confirmed the existing pin. |
| **PR / commit** | [Failed workflow run](https://github.com/loksai-codes/Pravah-/actions/runs/48231668385). Implementation PR pending a verifier sandbox decision. |
| **time spent** | Approximately five minutes of agent investigation. Maintainer time unrecorded. |

## Notes

The workflow stopped before starting the worker, so it could neither claim the job nor reserve publication. After the queued attempt expires, the dashboard can dispatch a replacement from the same finding.
