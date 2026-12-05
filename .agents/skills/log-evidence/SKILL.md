---
name: log-evidence
description: Use at the end of every Codex task (or any AI-assisted task) to write an Evidence Pack entry in evidence/ recording the stage, task, exact model, reasoning effort, why that model and effort, prompt summary, outcome, retries, PR/commit link and time spent. Do not use to edit or rewrite past entries except to add a missing link.
---

# Log evidence

The Evidence Pack proves lifecycle coverage and model and effort discipline. Entries must be honest: record failures, retries and the tool that actually did the work.

## Inputs

- The task just finished
- The exact model name and effort used. Do not guess. If unknown, write `unknown` and say why.
- PR or commit link, retries, time spent

## Steps

1. Copy `evidence/TEMPLATE.md` to `evidence/YYYY-MM-DD-<short-slug>.md`.
2. Fill in every field. For `stage`, use exactly one of: Understand, Specify, Plan, Build, Test, Review, Deploy, Automate, Package.
3. In `why`, explain the effort choice. Say so when you **lowered** effort to save time or **raised** it after a failure.
4. In `retries`, give the count and what went wrong on each try.
5. Do not paste secrets, customer code or personal data. Summarise the prompt and link to it.
6. Add a row for the entry in `evidence/stage-index.md` under its stage.
7. Commit with `docs(evidence): <slug>`.

## Outputs

- One new entry file and one updated index row

## Files touched

- `evidence/YYYY-MM-DD-<slug>.md`
- `evidence/stage-index.md`

## Done checklist

- [ ] Every template field filled; nothing invented
- [ ] Exact model name and effort recorded
- [ ] Stage index updated and the link works
- [ ] No secrets or personal data in the entry
