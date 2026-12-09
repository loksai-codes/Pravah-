# Check catalogue: PV-01 to PV-08

> Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md). Acceptance criteria: [SPEC.md](SPEC.md#checks-acceptance-criteria).

> [!IMPORTANT]
> **Legal wording needs lawyer review.** The "Related DPDP duty" column uses general duty names only. Each check's legal wording must be confirmed against the text of the DPDP Act and Rules, and ideally by a lawyer, before release. Exact section and rule numbers are intentionally left out until they are verified (see [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)). Pravah produces engineering readiness evidence. It is **not legal advice** and does not certify compliance.

| ID | Check | Detects | Related DPDP duty | Auto-fix in MVP | Fix agent effort |
| --- | --- | --- | --- | --- | --- |
| PV-01 | PII in plaintext logs | Personal fields passed to logger calls | Reasonable security safeguards | Yes: redaction middleware | medium |
| PV-02 | No erasure path | User-linked tables with no delete/anonymise route | Rights of the Data Principal (erasure) | Yes: erase endpoint | high |
| PV-03 | No data-access export | No route returning a user's own data | Rights of the Data Principal (access) | Yes: export endpoint | high |
| PV-04 | Collection without consent record | Forms/APIs storing personal data with no consent or purpose record | Notice and consent | Yes: consent table + middleware | high |
| PV-05 | Third-party processors receive PII | Analytics, email, payment SDK calls carrying personal fields | Processor accountability | No: listed in report | — |
| PV-06 | Child data without parental consent | Age/DOB fields with no guardian-consent flow | Verifiable parental consent | No: flagged | — |
| PV-07 | No log retention setting | Missing retention config for access logs | Security safeguards (log retention) | No: flagged | — |
| PV-08 | No breach runbook | No incident/breach procedure in the repo | Breach intimation | Template only | — |

The MVP has three fix agents: **log redaction** (PV-01), **export / erase endpoints** (PV-02, PV-03) and **consent record** (PV-04).

A PV-02, PV-03 or PV-04 fix is marked verified only after independent behaviour tests pass. These tests are owned by `packages/verifier/src/behaviour.ts`, not by the patch. If they fail or do not run, the fix opens as a draft PR labelled "needs human review" with the reason.

## Personal-data categories used by checks

The classifier labels fields as contact, government ID, financial, location, health, age or child data, credentials, or none. Each label carries a confidence and reason. Labels below 0.70 confidence are identified for review.

## Implemented checks

Each check has its own YAML metadata file at `packages/checks/pv-*/check.yaml` and a TypeScript evaluator in `packages/checks/src/evaluators/`. Checks aggregate related evidence into one finding per check. ChaiCart exercises all eight positive cases and the fixed variant exercises all eight closures.

PV-05 recognizes the SDKs listed in `packages/scanner/sinks.yaml`. An SDK rule can name argument properties that carry personal data by contract, such as the Resend recipient fields `to`, `cc`, `bcc` and `replyTo`. The scanner follows a client created behind a conditional (`key ? new Resend(key) : null`) and payloads returned directly by a local helper. Processors outside the list, and payloads built elsewhere, can still be missed. Every report lists this limitation and states that it is not a compliance certificate.

The CLI reads static evidence from the checkout. Erasure and export observations require an ownership-bound Prisma operation in the relevant handler. The report identifies runtime or deployment questions for human review.

To add or change a check, use the `add-privacy-check` skill in `.agents/skills/add-privacy-check/SKILL.md`.
