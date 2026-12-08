# Milestone 6b deterministic fix engine

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Build |
| **task** | Complete and verify the deterministic PV-01 through PV-04 fixers, Windows offline verifier, and production configuration. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | The coding model handled TypeScript transforms, tests, and deployment settings in one pass. High effort was needed to review authenticated data export and erasure, preserve existing data during the consent migration, and diagnose offline package installation without expanding the verifier's permissions. |
| **prompt** | Resume Milestone 6b on `codex/zero-cost-fixers`. Finish, document, and verify the four deterministic fixers on fresh ChaiCart. Keep production free of model credentials and pause for approval before changing Git history. |
| **outcome** | ChaiCart moved from 0.0% (0/8) to 50.0% (4/8). Each fix passed typecheck, tests, and a clean re-scan that closed the targeted finding without introducing new findings. The workspace build, lint, typecheck, 69 unit tests, and one seeded Chromium E2E test passed. |
| **retries** | Seven verification issues were corrected. Vitest's esbuild loader needed approved host access. Docker was stopped, so E2E used a disposable loopback PostgreSQL instance and installed Chromium. A regression test caught pnpm resolving to its package manifest, which had returned success without running the scripts. Prisma then needed explicit paths to both cached native engines. The Windows sandbox refused Node's test-worker subprocess, so ChaiCart loads its test files in process. Git's Windows worktree deletion failed on generated paths, so the runner now removes its verified temporary directory before clearing its registration. The consent test needed a mock for the earlier redaction patch. The fixture regression now executes all four generated tests together. |
| **PR / commit** | [Milestone 6b branch history](https://github.com/loksai-codes/Pravah-/commits/codex/zero-cost-fixers) |
| **time spent** | Approximately 55 minutes of agent wall time on the resumed task. Human time and the original WIP time were unmeasured. |

## Notes

- The baseline branch tip matched `origin/main`. The milestone WIP was available as working-tree changes.
- The maintainer approved publication as the single commit `feat: add deterministic privacy fix engine` on the milestone branch and `main`.
- Windows verification used Node 24.11.1, pnpm 10.28.2, and Codex CLI 0.174.0. The verifier copied the pre-populated pnpm store and matching native Prisma binaries into each isolated worktree and used the existing offline workspace-write profile for dependency installation and target scripts. A separate test confirmed the ChaiCart harness propagates actual test failures.
- Production and the default local engine require no model credentials. Hosted AI fixes require explicit preview configuration.
- **Tested, not implemented.** OpenRouter's `particle-ai/particle-1:free` completed an inference turn and failed the exact-file assertion. Ollama was unavailable on the test machine, so its inference smoke test remained unrun.
- The demo workflow passed YAML parsing and Bash syntax validation. The generated consent SQL preserved an existing SQLite order and cascaded consent on account erasure. Verification used local fixtures, a disposable PostgreSQL instance, and the Windows Codex sandbox.

**Effort raised after failure.** The maintainer recorded an effort raise after the verifier falsely reported success without running the target commands. The corrective session recorded high effort. Earlier effort was not recorded.
