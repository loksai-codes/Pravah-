# ADR 0006 — Demo jobs and data residency

- **Status** — Accepted for Milestone 6
- **Date** — 2026-12-05

Amplify serves the app and stores its database in Sydney, Australia (`ap-southeast-2`), because the AWS organization policy permits Amplify only in Sydney. See [ADR 0009](0009-sydney-region-due-to-org-policy.md). The demo runs only against a configured public ChaiCart repository, matched by GitHub ID and full name. GitHub-hosted Actions runners execute scans and fixes outside India. When preview AI mode is explicitly enabled, OpenAI handles demo fix requests under a separate spend-capped credential. List these as external processing in application and competition materials.

Next.js queues a job and dispatches the trusted `main` workflow. The workflow receives the kind and opaque ID. It derives separate claim and result tokens with an environment-specific shared secret. PostgreSQL permits a queued job to be claimed once within ten minutes and accepts one terminal result within twenty minutes of claim. Claim checks include current repository visibility and a repo-scoped GitHub App installation token. The runner uses an ephemeral checkout, bounded runtime and bounded structured output. It publishes verified fixes only to `pravah/fix-*` branches. Three scans per user per UTC day limit public demo load.

Indian data residency in Mumbai and a Fargate runner for private repositories remain roadmap work. A Mumbai deployment requires a standalone AWS account. The demo includes no private-repository job execution. A runner interruption can leave pending GitHub state or a published branch. Expired jobs surface as failed; a human reviews existing PRs before retrying an interrupted publication.
