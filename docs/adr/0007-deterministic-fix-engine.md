# ADR 0007 — Deterministic fixes by default

- **Status** — Accepted for Milestone 6b
- **Date** — 2026-12-08

Use scanner findings and Prisma relationship facts to select bounded TypeScript transforms for PV-01 through PV-04. Reject ambiguous logging expressions, unfamiliar authentication and routing, conflicting output files, and unsupported schema layouts. The transform inspects local code and makes no model requests.

The fixer prepares an isolated worktree and verifies the resulting commit through typecheck, tests, and a re-scan. Local and AI verification use the Codex workspace-write sandbox with networking disabled for repository scripts. Hosted deterministic verification uses network-disabled, non-root Node containers for repository scripts and the clean re-scan. Each container mounts only its own worktree. pnpm reads a copy of the pre-populated dependency cache and writes store, cache, and state data inside the worktree. The demo stages native Prisma binaries matching the trusted fixture’s lockfile so `prisma generate` can run offline. The demo worker keeps its publication and repository allowlist gates. Each new successful fix records its engine.

Production uses the deterministic engine. The optional OpenAI runner requires `PRAVAH_FIX_ENGINE=ai`, `PRAVAH_FIX_PROVIDER=openai`, and a configured model. Hosted AI fixes are available in preview. Model credentials stay outside generated patches and verifier subprocesses.

Provider evaluation, **tested, not implemented**

- OpenRouter free completed an inference turn, then failed the exact-file assertion in a scratch repository.
- Ollama was unavailable on the Windows test machine, so the local inference smoke test could not run.
