# Evaluation fixes B

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Review |
| **task** | Patch dependency advisories and improve hosted fix authorization, publication recovery, and the privacy notice. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | Security and data-handling changes needed careful review of credentials, access changes, partial writes, recovery races and migration compatibility. |
| **prompt** | Phase B of the evaluation fix round. Resolve critical and high advisories, close the specified authorization, interrupted-job and notice findings, and rerun tests and browser E2E. |
| **outcome** | npm audits went from 2 critical and 15 high to zero critical and high in the workspace, and from 4 high to zero high in ChaiCart. Build, lint, typecheck, unit tests, seeded browser E2E and migration drift passed locally. With the patched pnpm and dependency lockfiles, the Windows verifier closed PV-01 through PV-04 and reached 50.0% (4/8). Added regression coverage for denied GitHub write access, publication recovery and the privacy notice. |
| **retries** | One set of changes after independent security review. Versioned the worker protocol, added a publication lease and explicit deadlines, used rollback-readable interruption metadata, and tightened base, head and permission checks. |
| **PR / commit** | [Dependency patches](https://github.com/loksai-codes/Pravah-/commit/d5ea9c2), [Authorization and recovery](https://github.com/loksai-codes/Pravah-/commit/0262fce), [Independent review fixes](https://github.com/loksai-codes/Pravah-/commit/116be30) |
| **time spent** | About 35 minutes through implementation, independent review and local checks. Human time was not recorded. |

## Notes

- Remaining audit results were three moderate advisories in the workspace and one in ChaiCart. No critical or high advisories were accepted.
- An independent Codex CLI run used `gpt-6.2-sol` at high effort. Its findings and dispositions are in the [review log](../docs/REVIEW.md).
- The test uses disposable PostgreSQL and seeded browser auth. A matching web deployment and an authorized live demo are pending. GitHub reported no existing demo-worker runs before the protocol change.
