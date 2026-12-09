# Local privacy fix runner

Build Pravah and install the Codex CLI for its local sandbox. The default deterministic engine needs no model or API key. The target must be the root of a Git repository with a commit, a `package.json` with `typecheck` and `test` scripts, and an offline dependency cache for its lockfile. The host must support the Codex workspace-write sandbox. A failed sandbox or offline install ends the attempt.

```sh
pnpm build
pravah fix /path/to/repo --check PV-01
```

From a checkout, replace `pravah` with `node packages/cli/dist/index.js`. Supply `--log <file>` or set `PRAVAH_FIX_LOG` to override the default `~/.pravah/fix-attempts.jsonl`. Each line records the engine, check, branch, duration, verification result, reason, and verified commit when available. AI attempts also record the model, effort, and token usage when reported.

## Local Git and verification

The deterministic engine uses scan coordinates and ts-morph to mask supported logger values. The Prisma account templates require a recognized cookie-session helper returning the verified Prisma user ID and explicit `userId` ownership on linked models. The supported Next.js and Express adapters reuse that helper. The Express erase handler requires `PRAVAH_ACCOUNT_ORIGIN` to match the app's exact public origin. Consent support requires a matching signup and checkout shape and a SQLite migration history. Express signup clients must send affirmative `consent: true` after presenting notice version 1. Unsupported shapes fail before a patch is written.

The runner branches from the target's committed HEAD in a temporary worktree. For example, PV-01 at commit `12345678…` uses `pravah/fix-pv-01-12345678`. The caller's checkout and pending edits stay in place. Review the retained local branch before adopting the patch.

The selected engine supplies a patch and tests. The runner stages and commits the candidate, rebuilds the test worktree from that commit, and runs the target's `typecheck` and `test` scripts in an offline Codex sandbox. It then runs the same deterministic pipeline as `pravah check` against a separate clean checkout of the tested commit. Existing test and typecheck commands must remain in place. Verification requires both scripts to pass, the target check to close, and the re-scan to find no new findings or additional evidence for an existing finding. A rejected candidate branch is discarded when its locally created ref still matches the attempt's commit. The runner uses local Git operations only.

## Optional OpenAI mode

Hosted deterministic fixes use the worker's isolated Node container for verification. The local runner and the hosted AI path use Codex for sandboxed commands. [Hosted setup](../../docs/DEPLOY.md#2-prepare-the-github-demo)

Set `PRAVAH_FIX_ENGINE=ai`, `PRAVAH_FIX_PROVIDER=openai`, and `PRAVAH_FIX_MODEL` to the approved model ID, then configure Codex authentication. `PRAVAH_FIX_ENGINE` defaults to `deterministic`. A missing provider also selects the deterministic engine.

Provider evaluation, **tested, not implemented**

- OpenRouter returned HTTP 404 for `openai/gpt-oss-120b:free`. `particle-ai/particle-1:free` completed a streaming turn, then failed the scratch repository's exact-file assertion.
- The Ollama availability check found no local installation. The inference smoke test could not run.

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

Build Pravah, then prime the dependencies and Prisma engines from the trusted ChaiCart fixture before running the offline verifier.

```sh
pnpm --dir demo/chaicart install --frozen-lockfile
pnpm exec tsx scripts/demo-fix.ts
```

Use `PRAVAH_PNPM_STORE_DIR` to point to a custom pre-populated pnpm 10 store directory containing `v10` (the parent of the path printed by `pnpm store path`). The verifier copies the store's content and index into the scratch worktree for the frozen offline install. pnpm keeps its writable cache and state inside the worktree.

The demo gets its native Prisma engines from the trusted ChaiCart install. Other pnpm targets with Prisma can set `PRAVAH_PRISMA_ENGINES_DIR` to a trusted, pre-populated `@prisma/engines` package directory for the installed Prisma version and platform. The verifier copies the matching binaries into the worktree while keeping install scripts and networking disabled.

The demo script advances a fresh ChaiCart Git repository to each verified local branch, prints both readiness scores, and removes the copy and its temporary attempt log. ChaiCart runs its root-level `node:test` files in process so the same tests run on Node 20 and inside the Windows sandbox.

For the JSONL event shape, see [OpenAI's non-interactive evaluation example](https://developers.openai.com/blog/eval-skills).
