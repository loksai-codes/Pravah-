# Milestone 3 classifier and checks

| Field | Value |
| --- | --- |
| **date** | 2026-12-05 |
| **stage** | Build |
| **task** | Implement the deterministic classifier, optional structured-output ambiguity resolver, flow graph, eight evaluators, reporting and check CLI. |
| **tool used** | Codex desktop app, PowerShell, pnpm, Turborepo, Vitest and the compiled Node.js CLI |
| **model** | unknown (exact identifier unavailable) |
| **effort** | unknown (session setting unavailable) |
| **why this model / effort** | Model and effort settings were unavailable. The task required integrating the scanner, classifier, graph and checks, then verifying the evidence on positive and negative fixtures. |
| **prompt** | Implement `pravah check` with offline defaults, optional sanitized OpenAI classification, PV-01 through PV-08 and JSON, Markdown and HTML reports. Include fixture and classifier tests. |
| **outcome** | The frozen install and workspace build, lint, typecheck and test passed. Vitest passed 37 tests, including 24 classifier tests and five check/report tests. The compiled CLI produced each report format for ChaiCart with eight distinct findings and 0/8 checks closed. The fixed fixture produced zero findings and closed 8/8 checks. |
| **retries** | Fixed an AST function-body accessor type error, excluded fixture source from the checks build, and removed an unnecessary regex escape after the first root lint failed. The final root commands passed. |
| **PR / commit** | Pending approval on `codex/milestone-3-checks`. |
| **time spent** | Approximately 19 minutes of agent wall time. Human time was not measured. |

## Notes

Tests ran on Windows with Node.js 24.11.1 and pnpm 10.28.2. Model requests were disabled for the CLI checks, and the optional classifier tests used mocks to verify request shape, caching and fallback. The cache is bounded and process-local. Static matches identify controls and review items. Reports include the engineering-readiness and not-legal-advice framing.
