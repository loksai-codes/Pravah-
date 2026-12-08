# Fix the Prisma runtime in the Amplify preview

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Build |
| **task** | Fix database access in the Amplify Gen 3 preview and test the deployment artifact in CI. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | The failure crossed Prisma client generation, pnpm dependency resolution, Next.js file tracing, and the Amplify compute entrypoint. High effort supported testing the packaged runtime in isolation. |
| **prompt** | Diagnose 503 responses in the Sydney preview, choose and document a Prisma engine fix, add a package-level CI check, verify locally, and open a PR for approval before merging. The maintainer asked to leave deployment manual. |
| **outcome** | Prisma 6.19.3 uses the PostgreSQL driver adapter and a traced WebAssembly query compiler. Workspace lint, build, typecheck, unit tests, migration drift, seeding, and the Playwright smoke test passed locally. The final isolated package returned HTTP 204 from the database health route without a native Prisma engine. |
| **retries** | Eight local verification retries. The existing Windows install could not resolve a Prisma dependency, the Linux test snapshot initially lacked Git metadata, and the adapter treated the help flag as a directory. Packaging then needed pnpm on PATH. Smoke-test iterations corrected the adapter endpoint setting and fixture token length, added the missing WebAssembly trace, and avoided a PowerShell carriage return by mounting the script. |
| **PR / commit** | [PR #10](https://github.com/loksai-codes/Pravah-/pull/10) |
| **time spent** | Approximately 25 minutes of agent work. Maintainer time was not recorded. |

## Notes

The maintainer found the failure in production runtime logs for preview deployment
`gzzwkf0q7m` after the execution-role change. A read-only log check confirmed
the engine load failure. The first Rust-free bundle still returned 503 in local
testing because its query compiler was missing. The final smoke test ran the
actual packaged entrypoint from a read-only compute mount against disposable
PostgreSQL. [ADR 0011](../docs/adr/0011-prisma-client-engine-on-amplify.md)
