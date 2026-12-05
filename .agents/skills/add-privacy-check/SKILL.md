---
name: add-privacy-check
description: Use when adding or changing a PV-xx privacy check in packages/checks (YAML metadata, evaluator over the flow graph, fixtures, and the matching rows in docs/CHECKS.md and docs/SPEC.md). Do not use for extracting raw facts from code (use add-extractor) or for writing the auto-fix for a check (use write-fix-agent).
---

# Add a privacy check

The MVP catalogue is PV-01..PV-08 (see `docs/CHECKS.md`). Do not add PV-09 or later without the maintainer's approval.

## Inputs

- Check ID (`PV-xx`), title, what it detects, related DPDP duty name, and auto-fix status, all taken from `docs/CHECKS.md`
- The Given/When/Then criteria from `docs/SPEC.md`

## Steps

1. Read `AGENTS.md`, `docs/CHECKS.md` and the check's section in `docs/SPEC.md`.
2. Create a branch: `feat/check-pv-xx`.
3. Create `packages/checks/pv-xx-<slug>/check.yaml` with these fields: `id`, `title`, `detects`, `duty` (copy the wording from CHECKS.md exactly), `severity`, `autofix` (`yes` | `no` | `template`). Validate it with a Zod schema at load time.
4. Add fixtures: `fixtures/positive/` (a finding is expected) and `fixtures/negative/` (no finding is expected). Make them small Next.js/Express + Prisma snippets.
5. Write `evaluate.ts` as a pure function `(graph: FlowGraph, inventory: DataField[]) => Finding[]`. Each finding includes `checkId`, `severity`, `file` and `line`.
6. Write `evaluate.test.ts` covering every Given/When/Then in SPEC.md for this check.
7. Never write legal conclusions. Finding text says "relates to <duty>". Never use "violates" or "non-compliant".
8. Update `docs/CHECKS.md` and `docs/SPEC.md` if anything changed. Keep the note that legal wording needs lawyer review.
9. Run `pnpm --filter checks test` and typecheck (TODO until tooling exists).
10. Log evidence with the `log-evidence` skill.

## Outputs

- `check.yaml`, `evaluate.ts`, `evaluate.test.ts`, fixtures
- Updated doc rows

## Files touched

- `packages/checks/pv-xx-<slug>/**`
- `docs/CHECKS.md`, `docs/SPEC.md`
- `evidence/<date>-<slug>.md`, `evidence/stage-index.md`

## Done checklist

- [ ] Positive fixture produces a finding with file and line; negative fixture produces none
- [ ] The duty wording matches CHECKS.md exactly; no legal conclusions
- [ ] Typecheck and tests pass
- [ ] Docs updated
- [ ] Evidence entry written (suggested: frontier model, medium effort)
