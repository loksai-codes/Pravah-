# Amplify migration discovery and Sydney hosting

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Build |
| **task** | Fix Amplify Gen 3 migration discovery, add a Prisma drift check, and document the Sydney deployment. |
| **tool used** | Codex CLI |
| **model** | gpt-6.2-sol |
| **effort** | medium |
| **why this model / effort** | The fix needed version-specific AWS CLI and deployment evidence plus a PostgreSQL replay of both migration histories. The requested medium effort covered that work. |
| **prompt** | Fix the empty preview database by making the Milestone 6 SQL discoverable, verify schema parity, document the organization’s Sydney-only Amplify policy and Mumbai roadmap, then pause for commit approval. |
| **outcome** | Sydney deployment `81lzs2ojh4` recorded `migrations` as its source-relative directory and applied zero files. After moving both files without SQL edits, a read-only `migration list` showed both as pending. Build, lint, typecheck, unit tests, the seeded Playwright smoke test, and both PostgreSQL schema comparisons passed. A temporary schema drift probe failed with exit code 2 as expected. |
| **retries** | The read-only AWS commands needed the signed-in user context, the local PostgreSQL launcher needed a token outside the sandbox, Corepack needed access to its cache, Turbo needed the pinned pnpm shim ahead of the globally installed pnpm, and ESLint required explicit Node imports. The first PR CI run exposed a Prisma Client generation race on a clean checkout. CI now runs the build before typechecking. |
| **PR / commit** | [PR #5](https://github.com/loksai-codes/Pravah-/pull/5), starting with `1fc35bd389121a69cabeaddd0caaa18697f8ef52`. |
| **time spent** | Approximately 15 minutes elapsed. Maintainer time was not tracked. |

## Notes

The AWS CLI’s migration listing compares local filenames with the deployed migration record. Both local histories were replayed on disposable PostgreSQL 18 and compared with `schema.prisma`. CI runs the same drift check against its PostgreSQL 16 service. Applying the migrations in Sydney remains part of the maintainer’s redeploy. [AWS CLI migration source](https://github.com/aws/aws-cli/blob/2.43.3/awscli/customizations/amplifygen3/migration_core.py) · [Deploy runbook](../docs/DEPLOY.md) · [Region ADR](../docs/adr/0009-sydney-region-due-to-org-policy.md)

**Effort raised after failure.** The maintainer recorded an effort raise when migration discovery needed a second attempt. The corrective session recorded medium effort. Earlier effort was not recorded.
