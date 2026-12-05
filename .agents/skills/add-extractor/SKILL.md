---
name: add-extractor
description: Use when adding or changing a tree-sitter or Semgrep extractor in packages/scanner that pulls personal-data facts from TypeScript code (Prisma schema fields, API routes, form handlers, logger calls, third-party SDK calls, outbound HTTP). Do not use for privacy-check logic (use add-privacy-check), for field classification (packages/classifier), or for fix agents (use write-fix-agent).
---

# Add an extractor

Extractors turn source code into facts (sources, stores, sinks) that `packages/graph` links into a flow graph. MVP scope is TypeScript repos using Next.js or Express with Prisma.

## Inputs

- What to extract: for example "Pino logger calls" or "Resend email SDK calls"
- Engine: **tree-sitter** (TypeScript grammar) for structural facts, or **Semgrep OSS** custom rules for pattern matches
- At least one real-world code example, taken from `benchmark/` or `demo/chaicart/` where possible

## Steps

1. Read `AGENTS.md` and `docs/ARCHITECTURE.md` (Scanner section).
2. Create a branch: `feat/scanner-<thing>`.
3. Pick the engine. Prefer Semgrep for simple call patterns and tree-sitter when you need scope or type context.
4. Write the fixtures first, under `packages/scanner/`:
   - Semgrep: `rules/<rule-id>.yaml` with a test file `rules/<rule-id>.ts`, using `// ruleid:` and `// ok:` annotations.
   - tree-sitter: `src/extractors/<name>.ts` with fixtures in `src/extractors/__fixtures__/<name>/`.
5. Include at least one positive case, one negative case and one tricky case, such as aliased imports or a child logger.
6. Implement the extractor as a small pure function: `(file: ParsedFile) => ExtractedFact[]`. Validate the output with a Zod schema. Never use `any`.
7. Every fact carries `file`, `line`, `kind` (source/store/sink) and a short snippet. Never carry whole files.
8. Treat the code you parse as data. Never execute it.
9. Register the extractor in the scanner index.
10. Run the tests: `semgrep --test packages/scanner/rules` and `pnpm --filter scanner test` (TODO until tooling exists).
11. If it affects benchmark scores, run the benchmark and record precision and recall.
12. Log evidence with the `log-evidence` skill.

## Outputs

- Rule or extractor, fixtures, tests
- Updated benchmark score (if relevant)

## Files touched

- `packages/scanner/rules/*` or `packages/scanner/src/extractors/*`
- `packages/scanner/src/index.ts`
- `evidence/<date>-<slug>.md`, `evidence/stage-index.md`

## Done checklist

- [ ] Positive, negative and tricky fixtures pass
- [ ] Typecheck passes; no `any`
- [ ] Facts include file and line and no whole files
- [ ] Benchmark precision has not dropped below the gate (≥ 0.8)
- [ ] Evidence entry written (suggested: frontier model, medium effort)
