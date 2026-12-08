# ADR 0005 — Amplify Gen 3 hosting and data

- **Status** — Accepted for Milestone 6. Hosting region superseded by [ADR 0009](0009-sydney-region-due-to-org-policy.md).
- **Date** — 2026-12-05

Use Amplify Gen 3 Basic in Sydney (`ap-southeast-2`, see [ADR 0009](0009-sydney-region-due-to-org-policy.md)) for Next.js SSR, route handlers, the GitHub webhook and managed PostgreSQL. This replaces the demo hosting, API Gateway and standalone database portions of [ADR 0002](0002-aws-serverless-in-ap-south-1.md). Keep Auth.js because its GitHub App user-token callback already resolves authorized installations and repositories. Disable managed email/password sign-in.

Generate Prisma Client from the shared schema. In Amplify use the Gen 3 Postgres connector and Prisma's Postgres adapter with a small per-instance pool and renewable credentials. Amplify applies immutable SQL migrations with each deployment. The tables use RLS with no browser grants. The server connector bypasses RLS, so application authorization enforces ownership. Docker Compose and Prisma Migrate remain available for local development.

Use `preview` and `production`. Preview trusted same-repository PRs from `main` and `codex/*`, and leave production releases under maintainer control. Web rollback restores a prior deployment and its runtime configuration. Database changes use forward-compatible migrations. See [DEPLOY.md](../DEPLOY.md).
