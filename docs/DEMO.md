# Demo script: ChaiCart

> Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md).

The demo runs about three minutes and proves one thing: Pravah finds real personal-data leaks, fixes them with tested code, and stops new ones.

## Prepare ChaiCart (`demo/chaicart/`)

ChaiCart is a small Next.js + Prisma tea store with deliberate gaps:

| Planted gap | Expected finding |
| --- | --- |
| Checkout logs phone and address to Winston | PV-01 |
| Sends email to an analytics SDK | PV-05 |
| Stores date of birth with no guardian-consent flow | PV-06 |
| Has no account-deletion route | PV-02 |

The script also shows PV-04 (no consent record) and the export/erase fix (PV-02, PV-03). ChaiCart must therefore also lack a consent record and a data-export route. Confirm this when building it (see [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)).

## Script

| Time | Beat | What to show |
| --- | --- | --- |
| 0:00 | Hook | "Every Indian startup now has DPDP duties. Most can't say where their customers' phone numbers end up. Pravah can, in about a minute." |
| 0:20 | Connect | Sign in with GitHub, install the app on ChaiCart, click *Scan*. |
| 0:50 | Map | The flow map shows `phone` and `address` flowing from checkout into logs and an analytics call. Click a finding: file, line, and the DPDP duty it relates to. |
| 1:20 | Gaps | Show PV-02 (no erasure path), PV-04 (no consent record) and PV-06 (DOB without parental consent). |
| 1:40 | Fix | Click *Fix*: three PRs open (redaction middleware, export/erase endpoints, consent table + middleware), each with tests. Show CI going green. |
| 2:20 | Verify | Re-scan: the fixed findings close and the score rises. The remaining items need a human (processor contracts, notice wording), and the report says so. |
| 2:40 | Guard | Open a PR that logs a PAN number. The Pravah check fails with a one-line explanation. |
| 2:55 | Close | Show the Evidence Pack and the AWS deployment: "Built end to end with Codex, hosted in Mumbai." |

## Last slide: success targets

- Final field-detection precision ≥ 0.85 and recall ≥ 0.75 on the benchmark. The day-12 Build-stage gate is precision ≥ 0.80 to continue to product build. [Roadmap](ROADMAP.md#checklist)
- ≥ 70% of fix PRs green on first run
- Scan under 2 minutes for a 50k-line repo
- An Evidence Pack entry for every Codex task

Show measured numbers only. If a target was missed, show the real figure.

## Pre-demo checklist

- [ ] GitHub App key rotated
- [ ] RDS instance started
- [ ] ChaiCart reset to its vulnerable state
- [ ] Guardrail PR (PAN in logs) prepared on a branch
- [ ] "Not legal advice" visible on the report
