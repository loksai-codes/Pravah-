# Milestone 4 local fix agents and verifier

| Field | Value |
| --- | --- |
| **date** | 2026-12-05 |
| **stage** | Build |
| **task** | Implement local PV-01 through PV-04 fix agents, deterministic verification, audit records and the ChaiCart demo runner. |
| **tool used** | Codex desktop app, installed Codex CLI help and sandbox probe, Git, PowerShell, pnpm, TypeScript and Vitest |
| **model** | unknown (exact implementation session identifier unavailable) |
| **effort** | unknown (implementation session setting unavailable) |
| **why this model / effort** | Agent configuration uses medium effort for local logging redaction. PV-02 and PV-03 use high effort because both change authenticated, ownership-sensitive data access and erasure can be irreversible. PV-04 uses high effort because it changes collection behavior, Prisma relations and a migration while preserving existing user records. |
| **prompt** | Build `pravah fix` for four auto-fixable checks, with sandboxed Codex, budgets, local Git worktrees, deterministic verification, JSONL audit records and a manual demo. Await approval before committing. |
| **outcome** | Frozen offline install, root build, lint, typecheck and all 49 tests passed. Demo script lint and strict typecheck passed. Real-Git integration tests with mocked Codex retained a verified branch, discarded a failed branch, preserved a caller's pending edits, and wrote audit records. A model-free demo smoke test printed before and after readiness and logged all four attempts. |
| **retries** | A build initially exposed an imprecise dependency-preparation result type. A root lint run found an unsafe throw inside cleanup; both were corrected and checks rerun. Sandbox probes showed that the Windows app runtime provisioning service was unavailable, including from the host execution context. |
| **PR / commit** | Pending user approval on `codex/milestone-4-fixer`. |
| **time spent** | Approximately 24 minutes of agent wall time. Human time was not measured. |

## Notes

The installed Codex CLI was `0.173.0-alpha.4.1`. No live model runs were made. The ChaiCart demo smoke test stopped each attempt at model configuration and kept the before and after score at 0/8. The Codex CLI emits aggregate token counts at turn completion, so the runner rejects over-budget output at that gate. Wall-clock overruns stop the local command tree. GitHub PR creation is outside this milestone.
