# Local privacy fix runner

Build Pravah, sign in to Codex or configure its API authentication, and set `PRAVAH_FIX_MODEL` to the Codex model identifier you intend to use. The target must be the root of a Git repository with a commit, a `package.json`, and an offline dependency cache for its lockfile. The host must support the Codex workspace-write sandbox. A failed sandbox or offline install ends the attempt.

```sh
pnpm build
pravah fix /path/to/repo --check PV-01
```

From a checkout, replace `pravah` with `node packages/cli/dist/index.js`. Supply `--log <file>` or set `PRAVAH_FIX_LOG` to override the default `~/.pravah/fix-attempts.jsonl`. Each line contains the check, branch, model, effort, duration, token usage, verification result, reason, and verified commit when available.

## Local Git and verification

The runner branches from the target's committed HEAD in a temporary worktree. For example, PV-01 at commit `12345678…` uses `pravah/fix-pv-01-12345678`. The caller's checkout and pending edits stay in place. Review the retained local branch before adopting the patch.

The agent supplies a patch and tests. The runner stages and commits the candidate, rebuilds the test worktree from that commit, and runs the target's `typecheck` and `test` scripts in an offline Codex sandbox. It then runs the same deterministic pipeline as `pravah check` against a separate clean checkout of the tested commit. Existing test and typecheck commands must remain in place. Verification requires both scripts to pass, the target check to close, and the re-scan to find no new findings or additional evidence for an existing finding. A rejected candidate branch is discarded when its locally created ref still matches the attempt's commit. The runner uses local Git operations only.

## Codex invocation

Confirmed with `codex exec --help` and `codex sandbox --help` on Codex CLI `0.173.0-alpha.4.1`:

- `codex exec --json --ephemeral --ignore-user-config --ignore-rules --sandbox workspace-write --cd <worktree> --model <id> -` reads the prompt from stdin.
- `-c approval_policy="never"` prevents escalation. `-c sandbox_workspace_write.network_access=false` blocks network access for commands. Extra writable roots are empty and global temp exclusions keep command writes in the worktree. Command temporary files are directed to that worktree's ignored cache directory.
- `-c model_reasoning_effort="medium"` is used for PV-01. PV-02 through PV-04 use `"high"` because they change authenticated data access or deletion, or persist consent through a schema migration.
- Web search, hooks, plugins, project instructions and automatic delegation are disabled. Prompt evidence consists of file and line coordinates. The runner checks for recognizable credential patterns before invoking Codex. Use an appropriate isolated environment and a repository approved for model access.
- Verification uses `codex sandbox -P :workspace -C <worktree> -c sandbox_workspace_write.network_access=false -- <command>` on Windows. Linux and macOS insert `linux` or `macos` after `sandbox`. Dependency preparation uses the existing lockfile offline with install scripts disabled. Target verification scripts can generate needed artifacts using cached tools.

## Configuration and limits

`PRAVAH_FIX_MODEL_PV01` through `PRAVAH_FIX_MODEL_PV04` can override `PRAVAH_FIX_MODEL`. `PRAVAH_FIX_TIMEOUT_MS` and `PRAVAH_FIX_TOKEN_BUDGET` set positive integer limits, capped at 3,600,000 ms and 5,000,000 tokens. Defaults are 7 minutes and 220,000 input-plus-output tokens for PV-01, and 15 minutes and 500,000 tokens for PV-02 through PV-04.

The wall-clock deadline terminates the command tree on timeout and leaves separate time for Git cleanup. Codex exec reports aggregate token counts at turn completion. Pravah rejects a patch whose reported use exceeds the budget or whose usage is missing. The token gate cannot stop an in-progress turn before that usage event arrives.

## ChaiCart demonstration

After building and configuring Codex, run `pnpm exec tsx scripts/demo-fix.ts`. It copies tracked ChaiCart files into a fresh temporary Git repository, attempts PV-01 through PV-04, advances to each verified local branch, and prints the before and after readiness scores. The copy is removed and the attempt log is retained.

For the JSONL event shape, see [OpenAI's non-interactive evaluation example](https://developers.openai.com/blog/eval-skills).
