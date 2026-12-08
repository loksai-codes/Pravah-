# Evaluation fixes C

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Package |
| **task** | Prepare a reproducible video walkthrough and reconcile project claims, the evaluation, and the Evidence Pack. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | Reconcile historical model metadata with session records, verify claims across the project documentation, and run the real offline verifier before recording the video evidence. |
| **prompt** | Phase C of the evaluation fix round. Describe available functionality accurately, record a verified ChaiCart run for the video, fill the eight-stage index and identify remaining evaluation findings. |
| **outcome** | Recorded Windows ChaiCart output at the Phase B merge. The CLI confirmed PV-01 through PV-08 and the HTML report displayed “Not legal advice.” All four local fixes passed typecheck, tests and clean re-scan, taking readiness from 0.0% to 50.0%. The demo identifies Milestone 7 for the PR guardrail, and the index covers all eight lifecycle stages. |
| **retries** | No verifier retries. Corrected a documentation patch that had used an outdated repository-tree line. |
| **PR / commit** | [Demo, evaluation and evidence changes](https://github.com/loksai-codes/Pravah-/commit/07072749271aaa72600d780737233fca0d62cab0) |
| **time spent** | About 11 minutes through the documentation edits and verified run. Human time was not recorded. |

## Notes

- December 5 Codex app model and effort fields were recovered from session records tied to the corresponding task. The two effort-raise notes follow the maintainer’s account of the migration retry and the Milestone 6b false pass. The earlier settings for those two cases are `not recorded`.
- The video transcript records local verification. Live GitHub sign-in, demo job dispatch and independently passing target CI remain open.

[Verified transcript](chaicart-verified-run.txt) · [Timed demo script](../docs/DEMO.md) · [Evaluation findings](../docs/EVALUATION.md#resolved)
