# Verify hosted deterministic fixes in a network-disabled container

| Field | Value |
| --- | --- |
| **date** | 2026-12-09 |
| **stage** | Build |
| **task** | Run hosted deterministic ChaiCart verification without the Codex CLI. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | medium |
| **why this model / effort** | Medium effort fits a scoped workflow and verifier change that preserves the existing verification and publication gates. |
| **prompt** | Use a pinned, non-root Node container with networking disabled for deterministic verification, keep Codex for AI and local runs, and open a PR for approval. |
| **outcome** | The workflow selects one effective engine. Only AI setup installs Codex. Deterministic verification prepares frozen dependencies, runs Prisma generation through typecheck, runs tests, and re-scans a separate clean checkout. Local build, lint, typecheck, and 25 targeted unit tests passed. The Linux Docker smoke test verified PV-01 without Codex. |
| **retries** | One payload deployment retry with the shared lockfile after the legacy offline deployment lacked package metadata. One local build and test retry outside the Windows sandbox after dependency file reads failed. No local Docker daemon was available, so GitHub Actions ran the container smoke test. |
| **PR / commit** | [PR #12](https://github.com/loksai-codes/Pravah-/pull/12), [implementation](https://github.com/loksai-codes/Pravah-/commit/d7f0342), [Linux CI](https://github.com/loksai-codes/Pravah-/actions/runs/48236026556) |
| **time spent** | Approximately 15 minutes of agent work through the PR and verification. Maintainer time unrecorded. |

## Notes

The Linux amd64 Node 22.23.2 image uses a pinned manifest digest. Each container has two CPUs, 4 GiB of memory, 256 processes, and the remaining seven-minute fix budget. The worker primes the cache from the trusted fixture with lifecycle hooks disabled. Candidate dependencies are linked offline before typecheck and tests. Run #5 stopped before the worker claimed the job, so **Recover fix** queues a replacement after the ten-minute claim window.
