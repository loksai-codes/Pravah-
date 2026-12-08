# Evaluation fixes A

| Field | Value |
| --- | --- |
| **date** | 2026-12-08 |
| **stage** | Build |
| **task** | Fix the evaluation’s Windows checkout, Amplify Auth.js and health-route findings. |
| **tool used** | Codex CLI |
| **model** | `gpt-6.2-sol` |
| **effort** | high |
| **why this model / effort** | OAuth and reverse-proxy configuration required regression tests, an independent review and Windows verification through the real fixer. |
| **prompt** | Phase A of the evaluation fix round. Preserve authenticated database health, verify ChaiCart in a CRLF-configured checkout and document Amplify runtime configuration without deploying. |
| **outcome** | The real `pnpm exec tsx scripts/demo-fix.ts` completed successfully in a fresh Windows clone with `core.autocrlf=true`. Git reported LF for the ChaiCart source, Prisma schema and lockfile. PV-01 through PV-04 each passed typecheck, tests and re-scan. ChaiCart went from 0.0% (0/8) to 50.0% (4/8). The production build served the OAuth sign-in page and the two health routes with their expected statuses. Both PostgreSQL migration histories matched Prisma, and the seeded Playwright smoke test passed. |
| **retries** | Re-ran local tests with the pinned pnpm shim after Turbo found a different global pnpm. Adjusted Vitest’s NextAuth module resolution and replaced the proxy-origin fallback test after the independent review flagged that behavior. The Windows demo passed on its first full run. |
| **PR / commit** | [LF, Auth.js and health implementation](https://github.com/loksai-codes/Pravah-/commit/dd1668a96f0de5a6a4b9c121448a357cac30f714), [OAuth hardening after review](https://github.com/loksai-codes/Pravah-/commit/59578d3bf6715b8461494092bc713708d282b5a8) |
| **time spent** | About 17 minutes through local verification and evidence preparation. Human time was not recorded. |

## Notes

The independent read-only review used Codex CLI with `gpt-6.2-sol` at high effort. It found that allowing `AUTH_TRUST_HOST` alone could let a misconfigured production runtime derive the OAuth origin from proxy input. The production configuration now requires a canonical HTTPS `AUTH_URL`, and tests cover missing and invalid values. Hosted OAuth and job dispatch require a future deployment and smoke test.

The Windows Amplify adapter packaging attempt stopped at an NTFS symlink permission error. The Linux `checks` job performs adapter packaging.
