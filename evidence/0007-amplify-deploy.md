# Milestone 6 Amplify Gen 3 deployment preparation

| Field | Value |
| --- | --- |
| **date** | 2026-12-05 |
| **stage** | Build |
| **task** | Prepare the Amplify Gen 3 Basic competition deployment, managed data, and public demo jobs. |
| **tool used** | Codex desktop, Git, pnpm, Docker, Vitest, Playwright |
| **model** | Unknown. The exact model identifier is unavailable in this session. |
| **effort** | High reasoning was required for the design and verification. The configured session effort label is unavailable. |
| **why this model / effort** | The change crosses OAuth, database ownership, job claims, public workflow credentials, spend controls, and data residency. A mistake could expose credentials, clone a private repository, or exhaust the allowance during judging. |
| **prompt** | Plan and implement an Amplify-first deployment in Mumbai, then add the approved keep-alive, public demo restrictions, spend cap setup, and deployment runbook. Leave AWS deployment and commit to the maintainer's approval. |
| **outcome** | Implemented the Gen 3 config, managed Prisma connection and migration, credential-bound demo workflow and daily authenticated database probe, CI, revised architecture and runbook. Repository build, lint, typecheck, unit tests, seeded Chromium, and disposable PostgreSQL migration checks passed. The pinned Amplify adapter packaged the app on Linux and generated a 27-route deployment manifest. |
| **retries** | Replaced an initial Prisma proxy with typed asynchronous client initialization after a typecheck failure. The first adapter attempt with pnpm dlx failed resolving a bundled import on Windows. The documented npx invocation compiled Next.js, but Windows refused standalone symlinks. The same adapter packaged successfully in a disposable Linux container. |
| **PR / commit** | [Milestone 6 feature commit](https://github.com/loksai-codes/Pravah-/commit/64ad9c1d086fc0b806274eada37cafcc51408d90) |
| **time spent** | Agent wall time approximately 22 minutes. Human time was not measured. |

## Notes

The installed AWS CLI 2.39.1 did not recognize `amplifygen3`. Deployment commands were checked against the installed AWS Amplify skill and the official CLI reference. No AWS deployment or live GitHub job was run.
