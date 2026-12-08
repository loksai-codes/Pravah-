# ChaiCart demo script

ChaiCart is a fictional Next.js and SQLite tea store with eight planted privacy gaps. The three-minute video uses the local fixture to show a static scan and four verified fixes. Use the recorded run for the verification segment. [Fixture issues](../demo/chaicart/PLANTED_ISSUES.md) · [Recorded run](../evidence/chaicart-verified-run.txt)

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | ChaiCart checkout source and the local inventory | “ChaiCart’s checkout collects contact fields. Pravah traces where those fields go in the code.” |
| 0:35 | The printable HTML report and PV-01 evidence | “The scanner flagged eight planted gaps. This logger call receives checkout data. The report shows the file and line.” |
| 1:05 | The separate PV-02, PV-03 and PV-04 findings | “These findings point to missing account erasure, data export and consent records.” |
| 1:35 | The recorded local verifier output | “Pravah applied four deterministic fixes in a disposable ChaiCart checkout. Each candidate passed typecheck and tests, and the re-scan closed its target finding without reporting new ones.” |
| 2:20 | The 0% to 50% score and the four remaining fixture findings | “Four of eight checks closed. PV-05 through PV-08 remain for human review. The score describes this engineering fixture. Not legal advice.” |
| 2:45 | The Evidence Pack and the published Sydney preview landing page, if available | “The Evidence Pack links our implementation, review and test records. The public preview is hosted on AWS Amplify in Sydney.” |

The dashboard queues one finding per **Fix** click for the allowlisted public ChaiCart repository. The hosted worker and web API publish a draft PR and a **Pravah verifier** check for the verified commits. The recorded run shows local verification. Independent target-repository CI and the hosted OAuth-to-PR journey remain to be verified. The PR guardrail Action is planned for **Milestone 7**.

## Prepare the video

Use Node.js 22.12 or later, the workspace’s pinned pnpm and a working Codex CLI workspace-write sandbox. Install the fixture separately to cache its pnpm dependencies and native Prisma engines.

```sh
pnpm install --frozen-lockfile
pnpm --dir demo/chaicart install --frozen-lockfile
pnpm --filter '@pravah/cli...' build
node packages/cli/dist/index.js scan demo/chaicart --out inventory.json
node packages/cli/dist/index.js check demo/chaicart --format html --out report.html
pnpm exec tsx scripts/demo-fix.ts
```

The [recorded run](../evidence/chaicart-verified-run.txt) is the stdout of the last command at `869d6414368f8922f7868654e61938c52f7df904`, the Phase B merge. It ran on Windows with `core.autocrlf=true`, Node.js 24.11.1, pnpm 10.34.5 and Codex CLI 0.173.0-alpha.4.1. The script starts with an isolated copy of the fixture, verifies four commits using the offline sandbox, and removes the copy afterwards. To reproduce with a custom store, set `PRAVAH_PNPM_STORE_DIR` to the pre-populated directory containing `v10`. [Fixer setup](../packages/fixer/README.md#chaicart-demonstration)
