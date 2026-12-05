# Contributing to Pravah

Thanks for helping. Pravah is early-stage. Read [AGENTS.md](AGENTS.md) first: its rules apply to humans and AI agents alike.

## Ground rules

- Be kind. Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- Never commit secrets. Report security issues privately (see [SECURITY.md](SECURITY.md)).
- No "compliant" badges, certification wording or legal advice in code, UI or docs.
- No new AWS service without an ADR in [docs/adr/](docs/adr/0001-record-architecture-decisions.md).

## Workflow

1. Open or pick an issue.
2. Create a branch from `main` (for example `feat/scanner-pino-logger`). Never push to `main`.
3. Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`, `ci:`.
4. Write tests next to the code (Vitest; Playwright for E2E).
5. Run lint, typecheck and tests locally. These commands are TODO until the tooling exists, so see [AGENTS.md](AGENTS.md#commands).
6. If you used an AI agent, add an [Evidence Pack](evidence/README.md) entry.
7. Open a PR using the template and fill in the privacy-impact section.

## Coding standards

TypeScript strict, no `any`, Zod validation for external input, and small pure functions. Details are in [AGENTS.md](AGENTS.md#coding-standards).

## Adding checks, extractors or fix agents

Use the matching skill in `.agents/skills/`: `add-privacy-check`, `add-extractor` or `write-fix-agent`.

## Legal wording

Changes to the check-to-duty mapping in [docs/CHECKS.md](docs/CHECKS.md) need maintainer approval and, before release, lawyer review.
