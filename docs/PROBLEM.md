# Problem

> Stage 1: Understand. Source of truth: [PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md).

## The problem

Teams at Indian startups cannot see where personal data is collected, stored, shared or leaked in their own code. That makes DPDP readiness manual guesswork.

Most of these teams have no privacy engineer. Personal data such as phone numbers, addresses, Aadhaar or PAN numbers and dates of birth moves from forms into database tables, then into logs, analytics SDKs, payment and email processors, and exports. Nobody has a map of it.

## Why now

The DPDP Rules were notified in November 2025 with an 18-month phased timeline. Penalties reach ₹250 crore for failed security safeguards ([PIB backgrounder](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf)).

## Who it is for

CTOs and developers at Indian startups and SaaS SMEs that have no privacy engineer.

### Persona: Priya (illustrative)

> Priya is an illustrative persona built from the target user in the project doc. She is **not** an interview subject. Replace or confirm her details with real interview findings.

- **Role:** CTO of a 12-person startup in Bengaluru.
- **Stack:** Next.js + Prisma on TypeScript, which matches Pravah's MVP scope.
- **Situation:** Her team ships fast, and nobody owns privacy. She has heard of the DPDP Rules but doesn't know which parts apply to her code.
- **Pain:** She can't answer "where do our customers' phone numbers end up?" without reading the whole codebase.
- **What she wants:** a concrete list of what to fix, fixes she can review as normal PRs, and a CI check that stops regressions.
- **What she does not want:** a "compliance" badge she can't defend, or legal advice from a tool.

## Evidence

Only facts from the project doc are listed here. Interview findings will be added after Days 1–3.

| Claim | Source |
| --- | --- |
| DPDP Rules notified November 2025, 18-month phased timeline | [PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf) |
| Penalties reach ₹250 crore for failed security safeguards | [PIB](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf) |
| Target teams have no privacy engineer | Project doc (assumption to validate in interviews) |

## Interview plan (Days 1–3)

**Goal:** interview 8–10 startup CTOs and one privacy lawyer, then write a go/no-go note.

**Recruiting criteria:** CTO or lead engineer at an Indian startup or SaaS SME, with a team of 5–50 people, using TypeScript (ideally Next.js/Express + Prisma), with no dedicated privacy engineer.

**Format:** 30-minute call. Ask before recording. Store notes without the interviewee's name unless they agree to be named. Pravah follows its own data-minimisation rules here too.

### Questions for CTOs

1. Walk me through what personal data your product collects today.
2. If I asked where a customer's phone number ends up (tables, logs, third parties), how would you find out? How long would it take?
3. Which third-party SDKs (analytics, email, payments) receive user data? Who decided that?
4. Do your logs contain personal data? How do you know?
5. If a user asked you to delete or export all their data, what would you do today?
6. Do you record consent or purpose when you collect data? Where?
7. Do you collect age or date of birth? What happens if the user is a child?
8. What do you know about the DPDP Rules and their timeline? Who in your company owns this?
9. Have you used any privacy or security scanning tool? What did you like or hate about it?
10. Would you install a GitHub App that reads your repo? What would make you trust it, or refuse?
11. Would you merge an automatically generated PR that adds an erase endpoint? What would you need to see first?
12. Would a CI check that fails on new PII-in-logs help you, or annoy you?
13. What would make this worth paying for? (Billing is out of MVP scope, but this is signal.)

### Questions for the privacy lawyer

1. Do the duty names in [CHECKS.md](CHECKS.md) map correctly to the DPDP Act and Rules? What are the exact provisions?
2. Which checks can code meaningfully address, and which need process or contracts?
3. What wording must Pravah avoid so it is not seen as giving legal advice?
4. What should a breach runbook template (PV-08) contain at minimum?

### Output

- Quotes added to this file. Anonymise them unless the person agreed to be named.
- `benchmark/` labelled field set (see [ROADMAP.md](ROADMAP.md)).
- Go/no-go note appended below.

## Go/no-go note

_TODO after interviews._
