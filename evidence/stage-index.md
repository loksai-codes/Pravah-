# Evidence by stage

Each lifecycle stage links to checked-in records or a working artifact. The project plan lists additional targets. [Roadmap](../docs/ROADMAP.md)

| # | Stage | Days | Stage doc | Entries |
| --- | --- | --- | --- | --- |
| 1 | Understand | 1–3 | [PROBLEM.md](../docs/PROBLEM.md) | [Repository foundation](0001-repo-foundation.md). The problem statement and illustrative persona are documented. Interviews are not recorded. |
| 2 | Specify | 4 | [SPEC.md](../docs/SPEC.md), [CHECKS.md](../docs/CHECKS.md) | [Repository foundation](0001-repo-foundation.md) |
| 3 | Plan | 5 | [ARCHITECTURE.md](../docs/ARCHITECTURE.md), [THREATS.md](../docs/THREATS.md), [ADRs](../docs/adr/0001-record-architecture-decisions.md) | [Repository foundation](0001-repo-foundation.md) |
| 4 | Build | 6–18 | [ARCHITECTURE.md](../docs/ARCHITECTURE.md) | [Monorepo setup and ChaiCart demo](0002-monorepo-and-chaicart.md), [Milestone 2 scanner](0003-scanner.md), [Milestone 3 classifier and checks](0004-classifier-and-checks.md), [Milestone 4 fix agents](0005-fix-agents.md), [Milestone 5 dashboard and GitHub integration](0006-dashboard-and-github.md), [Milestone 6 Amplify deployment preparation](0007-amplify-deploy.md), [Milestone 6b deterministic fix engine](0008-zero-cost-fixers.md), [Amplify migration discovery and Sydney hosting](0009-amplify-migrations-and-region.md), [Evaluation fixes A](0010-eval-fixes-a.md), [Prisma engine on Amplify](2026-12-08-amplify-prisma-engine.md), [Hosted demo worker diagnostics](2026-12-09-hosted-demo-worker.md), [Hosted deterministic container](2026-12-09-hosted-deterministic-container.md), [Public ChaiCart verification](2026-12-09-hosted-public-verification.md), [Pravah UI redesign](2026-12-09-ui-redesign.md), [README end-to-end guide](2026-12-09-readme-end-to-end.md) |
| 5 | Test | 19–21 | [SPEC.md](../docs/SPEC.md), [CI workflow](../.github/workflows/ci.yml) | [Generated output lint ignores](2026-12-05-lint-generated-output.md), [Windows verifier](0010-eval-fixes-a.md), [Security and browser checks](0011-eval-fixes-b.md), [Hosted PV-01 sandbox failure](2026-12-09-hosted-fix-sandbox.md) |
| 6 | Review | 22 | [REVIEW.md](../docs/REVIEW.md) | [Independent evaluation](../docs/EVALUATION.md), [Evaluation fixes B](0011-eval-fixes-b.md) |
| 7 | Deploy | 23–25 | [DEPLOY.md](../docs/DEPLOY.md), [Sydney decision](../docs/adr/0009-sydney-region-due-to-org-policy.md) | [Amplify deployment preparation](0007-amplify-deploy.md), [Sydney preview and migrations](0009-amplify-migrations-and-region.md), [Amplify preview binding size](2026-12-08-amplify-env-size.md) |
| 8 | Automate | 26–28 | [Judging database health workflow](../.github/workflows/judging-keepalive.yml) | [Scheduled health workflow preparation](0007-amplify-deploy.md). The PR guardrail is planned for Milestone 7. |
| | Package | | [DEMO.md](../docs/DEMO.md) | [Initial Git commit](2026-12-05-initial-commit.md), [Push the initial branch](2026-12-05-push-initial-branch.md), [Publish the repository foundation](2026-12-05-push-foundation.md), [Publish Milestones 1 and 2](2026-12-05-publish-milestones.md), [Publish Milestone 3](2026-12-05-publish-milestone-3.md), [Publish Milestone 4](2026-12-05-publish-milestone-4.md), [Publish Milestone 5](2026-12-05-publish-milestone-5.md), [Publish Milestone 6](2026-12-05-publish-milestone-6.md), [Evaluation fixes C](0012-eval-fixes-c.md), [Recorded ChaiCart output](chaicart-verified-run.txt) |

## Model and effort provenance

The December 5 Codex app task entries record `gpt-6.2-sol` at low effort. The local sessions identify those settings and contain the edits or Git operations for the corresponding entries. These are configured sessions, so an earlier entry’s description of the difficulty of a task does not set its recorded effort.

| Record | Surface | Model | Effort |
| --- | --- | --- | --- |
| [Milestone 6b correction](0008-zero-cost-fixers.md) | Codex CLI | `gpt-6.2-sol` | high |
| [Migration discovery and Sydney region](0009-amplify-migrations-and-region.md) | Codex CLI | `gpt-6.2-sol` | medium |
| [Independent evaluation write-up](../docs/EVALUATION.md) | Codex CLI | `gpt-6.2-sol` | high |
| [Evaluation fixes A](0010-eval-fixes-a.md), [B](0011-eval-fixes-b.md), [C](0012-eval-fixes-c.md) | Codex CLI | `gpt-6.2-sol` | high |

The maintainer reported two effort raises after failure. One followed the initial migration discovery attempt and one followed the Milestone 6b verifier false pass. Both entries identify the corrective session, with earlier effort marked `not recorded`. A separate effort reduction to save time is `not recorded`.
