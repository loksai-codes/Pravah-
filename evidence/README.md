# Evidence Pack

The Evidence Pack is the build log of Pravah. It has **one entry per AI-assisted task**, recording which stage of the lifecycle it served, which model and reasoning effort were used, why, and what actually happened, including retries and failures.

## Why it exists

Pravah is built for the GeeksforGeeks × OpenAI "Build with Codex" challenge. Two judging criteria depend directly on this folder:

- **Lifecycle Coverage:** every one of the 8 stages (Understand → Specify → Plan → Build → Test → Review → Deploy → Automate) should have dated entries.
- **Model and Reasoning-Effort Discipline:** each entry says why that model tier and effort were chosen, including cases where effort was **lowered** to save time and **raised** after a failure.

## How to read it (for judges)

1. Start at [stage-index.md](stage-index.md). It has one table of the 8 stages, each linking to its entries.
2. Open any entry. Each one follows [TEMPLATE.md](TEMPLATE.md): stage, task, tool used, model, effort, why, prompt summary, outcome, retries, PR or commit link, and time spent.

No entries have been written yet. They are added as the build progresses.
3. Follow the PR or commit link to see the code and the CI result.
4. Compare an entry's effort with the policy in [AGENTS.md](../AGENTS.md#model-and-reasoning-effort-policy). Any deviation should be explained in `why`.

## Honesty rules

- Record the tool that actually did the work. If a task was done with a tool other than Codex, say so.
- Record failed attempts and closed fix PRs, not just successes.
- Never paste secrets, customer code or personal data.

## How to add an entry

Use the `log-evidence` skill (`.agents/skills/log-evidence/SKILL.md`), or copy [TEMPLATE.md](TEMPLATE.md) to `YYYY-MM-DD-<slug>.md` and add a row in [stage-index.md](stage-index.md).
