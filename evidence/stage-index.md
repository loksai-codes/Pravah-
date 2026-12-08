# Evidence by stage

One row per stage. Add entry links to the **Entries** column as they are written, newest last. The plan for each stage is in [docs/ROADMAP.md](../docs/ROADMAP.md).

| # | Stage | Days | Stage doc | Entries |
| --- | --- | --- | --- | --- |
| 1 | Understand | 1–3 | [PROBLEM.md](../docs/PROBLEM.md) | |
| 2 | Specify | 4 | [SPEC.md](../docs/SPEC.md), [CHECKS.md](../docs/CHECKS.md) | [Repository foundation](0001-repo-foundation.md) |
| 3 | Plan | 5 | [ARCHITECTURE.md](../docs/ARCHITECTURE.md), [THREATS.md](../docs/THREATS.md), [ADRs](../docs/adr/0001-record-architecture-decisions.md) | [Repository foundation](0001-repo-foundation.md) |
| 4 | Build | 6–18 | [ARCHITECTURE.md](../docs/ARCHITECTURE.md) | [Monorepo setup and ChaiCart demo](0002-monorepo-and-chaicart.md), [Milestone 2 scanner](0003-scanner.md), [Milestone 3 classifier and checks](0004-classifier-and-checks.md), [Milestone 4 fix agents](0005-fix-agents.md), [Milestone 5 dashboard and GitHub integration](0006-dashboard-and-github.md), [Milestone 6 Amplify deployment preparation](0007-amplify-deploy.md), [Milestone 6b deterministic fix engine](0008-zero-cost-fixers.md), [Amplify migration discovery and Sydney hosting](0009-amplify-migrations-and-region.md), [Evaluation fixes A](0010-eval-fixes-a.md) |
| 5 | Test | 19–21 | [SPEC.md](../docs/SPEC.md) | [Generated output lint ignores](2026-12-05-lint-generated-output.md) |
| 6 | Review | 22 | [REVIEW.md](../docs/REVIEW.md) | [Evaluation fixes B](0011-eval-fixes-b.md) |
| 7 | Deploy | 23–25 | [COSTS.md](../docs/COSTS.md), [ADR 0002](../docs/adr/0002-aws-serverless-in-ap-south-1.md) | |
| 8 | Automate | 26–28 | [ROADMAP.md](../docs/ROADMAP.md) | |
| | Package | | | [Initial Git commit](2026-12-05-initial-commit.md), [Push the initial branch](2026-12-05-push-initial-branch.md), [Publish the repository foundation](2026-12-05-push-foundation.md), [Publish Milestones 1 and 2](2026-12-05-publish-milestones.md), [Publish Milestone 3](2026-12-05-publish-milestone-3.md), [Publish Milestone 4](2026-12-05-publish-milestone-4.md), [Publish Milestone 5](2026-12-05-publish-milestone-5.md), [Publish Milestone 6](2026-12-05-publish-milestone-6.md) |

## Discipline checklist

- [ ] At least one entry where effort was **lowered** to save time
- [ ] At least one entry where effort was **raised** after a failure
- [ ] Every stage 1–8 has at least one entry
