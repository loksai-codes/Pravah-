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

## Personal-data categories used by checks

The classifier labels fields as: contact, government ID (such as Aadhaar or PAN), financial, location, health, and age/child. Each label carries a confidence score. Low-confidence labels go to a review queue.

## Check file layout (planned)

```
packages/checks/
├─ pv-01-pii-in-logs/
│  ├─ check.yaml        # metadata: id, title, duty, severity, autofix
│  ├─ evaluate.ts       # evaluator over the flow graph
│  ├─ evaluate.test.ts
│  └─ fixtures/
│     ├─ positive/      # should produce a finding
│     └─ negative/      # should not
└─ ...
```

To add or change a check, use the `add-privacy-check` skill in `.agents/skills/add-privacy-check/SKILL.md`.
