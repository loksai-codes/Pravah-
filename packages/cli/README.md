# Pravah CLI

Build the workspace with `pnpm build`. When `@pravah/cli` is installed, its executable is `pravah`:

```sh
pravah scan demo/chaicart --out inventory.json
pravah check demo/chaicart --format json --out report.json
pravah check demo/chaicart --format md --out report.md
pravah check demo/chaicart --format html --out report.html
```

From a checkout, use `node packages/cli/dist/index.js` in place of `pravah`. Running `pravah check <repoPath>` prints Markdown to stdout. Findings are report data, so a successful scan exits successfully even when findings are open.

The report lists all eight checks, evidence, and tasks for human review. Readiness is the fraction of applicable checks without an open finding. With zero applicable checks, the score is null in JSON and the other formats show “No applicable checks”. The HTML report is standalone and printable.

## Local fixes

Use `pravah fix <repoPath> --check PV-01` to prepare a local fix. The eligible checks are PV-01 through PV-04. The command exits successfully when the candidate passes local typecheck, tests and re-scan. See the [fixer README](../fixer/README.md) for sandbox setup, limits and the attempt log.

## Optional model classification

The default is deterministic and offline. To allow an OpenAI request for labels below 0.70 confidence, set `PRAVAH_LLM=1`, `PRAVAH_CLASSIFIER_MODEL` and `OPENAI_API_KEY` in your runtime environment. Missing values, rejected output or request failure fall back to the rules. No environment file is needed.

A request contains only the field identifier, type, schema model name and three redacted surrounding Prisma lines. Literal values and comments are removed. Validated results are cached in memory by request hash for the lifetime of the process.

Static evidence can show a guard, an ownership-bound query or a redaction setting. Review whether those controls are correct at runtime. Engineering readiness evidence. Not legal advice.
