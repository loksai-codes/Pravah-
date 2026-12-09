# Pravah independent product and engineering evaluation

**Review date:** 9 December 2026. **Baseline:** main at 9500c69. Evidence comes from source review, local execution, read-only preview GETs and public GitHub records. Observed failures and untested risks are distinguished below. No authenticated writes, load tests, live security probes, deployment or merge.

## Verdict

Pravah is a credible privacy-engineering prototype with one demonstrated hosted repair loop. I would restrict it to public demos and supervised read-only pilots. Its best decision is coupling a narrow deterministic patch to tests, a clean-commit re-scan, and a human-reviewed draft PR. Its worst decision is allowing incomplete heuristic coverage to look like closure. The external scans exposed both useful detections and misleading results, and a real repo produced over 31,000 edges. The hosted design also lacks durable demand control, defense-in-depth tenancy and verified data lifecycle operations. Expand only after proving accuracy on supported code shapes, making job outcomes recoverable, and testing private-repository boundaries; keep erasure, export and consent patches gated individually.

| Dimension | /10 | Justification |
| --- | ---: | --- |
| Idea | 8 | Strong developer problem and a useful repair workflow. Buyer demand and independent rule interpretation remain unvalidated. |
| Product/UX | 6 | Clear seeded experience and useful code evidence. Restricted onboarding, weak failure guidance and large graphs constrain real use. |
| Architecture | 7 | Disciplined demo boundaries and verification. Private multi-tenant execution needs a different operational envelope. |
| Code quality | 7 | Good package boundaries and runtime validation. Large transforms and parallel execution paths raise change risk. |
| Testing | 6 | Strong fixtures, verification and workflow smoke. External accuracy, tenant isolation and production failure modes lack convincing tests. |
| Security/Privacy | 6 | Good least-privilege intent and isolation for public jobs. Tenant defense, abuse controls and retention are insufficient for private code. |
| Operability | 5 | Sanitized diagnostics and manual recovery exist. Reconciliation, capacity evidence and tested restore are missing. |
| Documentation | 7 | ADRs explain important trade-offs. The hosted proof, operational contract and examples need a current pass. |

## 1. Idea

Small Indian startup teams shipping web products need to know where personal data goes as code and integrations change. Pravah targets the engineering lead who needs code-linked DPDP readiness evidence and fixes the team can review in GitHub.

The problem is real. The seeded app shows logging, processor, export and deletion issues in concrete code. External repositories show the underlying data-flow problem independently of Pravah's fixtures. India's notified DPDP Rules make the topic material, but legal applicability still requires context about purposes, authority, notice and processing. The persona is explicitly illustrative, assumptions are labelled, and the interview conclusions are still a TODO (docs/PROBLEM.md:21,38,42–79). There is no demonstrated buyer research, time-saved baseline, external labelled corpus, or documented legal validation of the rules. [Official DPDP Rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf)

- **Privacy code scanners:** Privado already offers code-derived maps, privacy findings, and developer integrations. Static mapping, developer tickets, and continuous findings are established approaches. [Privado](https://www.privado.ai/solutions/privacy-code-scanning)
- **Compliance platforms:** A platform like OneTrust addresses organization-wide inventory, assessments and workflow across systems. Pravah can contribute code evidence; it cannot infer policies, vendor contracts or off-code workflows. [OneTrust data mapping](https://www.onetrust.com/products/data-mapping/)
- **Manual audits:** People can follow runtime configuration, discretionary policy, regional processing and retention exceptions. They are expensive to repeat. The strongest automation target is gathering reproducible code evidence and proposing bounded repairs.
- **Differentiation:** DPDP-oriented engineering rules plus deterministic fixes, commit-bound verification and reviewable draft PRs make a useful narrow combination. ChaiCart proves one hosted instance. This does not establish market novelty. The PR guardrail is a placeholder under action/; do not include it in a current product pitch.

The idea risks are legal overinterpretation, false reassurance from misses, false positives creating alert fatigue, green checks lending excessive credibility to generated changes, and a narrow support matrix. Publish capability and failure boundaries before trying to increase the number of rules.

## 2. Product and observed workflow

### Live journey and proof limits

| Stage | Observation and first-use friction |
| --- | --- |
| Landing and privacy | Both returned 200. The updated headline and notice render. The hero promises to fix leaks while the hosted scope is one public repo. Put the allowlist and write-access prerequisite next to sign-in. [Preview](https://preview-xe66--pravah.amplify.app/) · [Privacy](https://preview-xe66--pravah.amplify.app/privacy) |
| Sign-in and connection | GET sign-in and GitHub finish returned 200. Anonymous /repos streamed a Next redirect marker and exposed no demo repo content. Sign-in, install and reauthorization are separate transitions. Give the user a progress checklist and explain why “Refresh GitHub access” is needed. A missing app slug leaves the connect CTA absent (apps/web/app/repos/page.tsx:16–25,54–59). |
| Scan | Hosted scan #4 completed its worker step. This confirms a successful hosted execution, not a fresh browser login replay. The user has a three-per-UTC-day cap and server-action responses can lead to raw 403/409/429/503 pages rather than a contextual next step (apps/web/app/api/actions/route.ts:47–94). [Scan #4](https://github.com/loksai-codes/Pravah-/actions/runs/48230834425) |
| Map and findings | Current main moves edge labels into **View field paths**, adds dashed risky edges and switches orientation on mobile. The reported overlap is addressed for the seeded view. Every parsed node/edge still reaches React Flow; fit-to-view and an unfiltered edge list fail at real graph density. Start with a finding-centered subgraph, group by model and sink, search field names and offer a keyboard-readable trace table (apps/web/app/scans/[id]/map.tsx; packages/graph/src/index.ts:131–163). |
| Fix and PR | Fix #8 completed; ChaiCart PR #1 is open with a successful Pravah verifier check. It changes a logging callsite and adds a helper, test and test command. Runs #5–#7 failed before #8. Failure copy cannot say whether the base moved, the shape was unsupported, the dependency cache missed or a test failed. Give users safe reason codes and recovery steps. A verified draft is still awaiting human review. [Fix #8](https://github.com/loksai-codes/Pravah-/actions/runs/48242618553) · [ChaiCart PR](https://github.com/loksai-codes/chaicart-demo/pull/1) |

The live preview was never asked to sign in, install, scan, fix or publish. The hosted journey is reconstructed from public evidence and source, so auth/install user experience and private dashboard state were not independently observed live. Checks used GET /, /privacy, /repos, /api/auth/signin, /github/finish and /health. Anonymous /repos and /scans/nonexistent triggered streamed redirects. /health returned 204. The seeded local journey passed with development authentication and a synthetic verification transition: `pnpm --filter @pravah/web exec playwright test e2e/dashboard.spec.ts --output <scratch>/playwright`. It confirmed sign-in, map/evidence display, JSON download, queueing and subsequent verified-PR UI. The public draft was independently confirmed OPEN, at head a7229bb and base 9e2e338.

### Scanner accuracy and report quality

I shallow-cloned two real Next.js and Prisma applications into temporary storage, ran the existing built scanner, and sampled the differences against source. No application dependencies or third-party app code were executed. These annotations are examples, not a denominator for precision or recall.

~~~powershell
git clone --depth 1 https://github.com/dubinc/dub.git <scratch>/dub
git clone --depth 1 https://github.com/mfts/papermark.git <scratch>/papermark
node packages/cli/dist/index.js check demo/chaicart --format json --out <scratch>/chaicart.json
node packages/cli/dist/index.js check demo/chaicart --format html --out <scratch>/chaicart.html
node packages/cli/dist/index.js check <scratch>/dub --format json --out <scratch>/dub.json
node packages/cli/dist/index.js check <scratch>/papermark --format json --out <scratch>/papermark.json
~~~

| Input and revision | Results | Source-level review |
| --- | --- | --- |
| Embedded ChaiCart, 9500c69 | 19 classified fields, 28 edges, 8 open / 8 applicable, 0 diagnostics | PV-01 identifies the planted log at demo/chaicart/app/actions.ts:89. PV-05 picks up the outbound path at line 90. All eight planted check IDs appear. An authored fixture validates regression behavior on known shapes. |
| Dub, d491d094ff6d0285916338ce9df27a21690df4e8 | 402 fields, 5,897 edges, 5 open / 6 applicable, PV-05 closed, 0 diagnostics | **TP:** PV-01 catches a conditional path logging original and rewritten email recipients. **Miss:** PV-05 closed despite Resend receiving the recipient via its SDK. The processor call is real; its governance remains unassessed. **Needs reconciliation:** PV-02's absence claim is too broad without examining the existing account deletion flow and distinguishing user vs. customer records. [Log](https://github.com/dubinc/dub/blob/d491d094ff6d0285916338ce9df27a21690df4e8/packages/email/src/send-via-resend.ts#L26-L32) · [Recipient and send](https://github.com/dubinc/dub/blob/d491d094ff6d0285916338ce9df27a21690df4e8/packages/email/src/send-via-resend.ts#L59-L100) · [Deletion UI](https://github.com/dubinc/dub/blob/d491d094ff6d0285916338ce9df27a21690df4e8/apps/web/ui/account/delete-account.tsx#L16) |
| Papermark, ed19717ec02a1ac79aecf5569159aa9d2d869312 | 891 fields, 31,368 edges, 7 open / 7 applicable, 0 diagnostics | **TP:** PV-05 catches analytics capturing viewer email. **FP evidence item:** PV-01 calls a generic webhook display name personal data without establishing identity semantics; the input is labelled for the webhook, not a person. Remove that debug log anyway. **Unproven inference:** PV-04 locates an email-bearing viewer write; the source also tracks verification and team scope, and neither proves the privacy notice or lawful basis. [Analytics](https://github.com/mfts/papermark/blob/ed19717ec02a1ac79aecf5569159aa9d2d869312/components/view/document-view.tsx#L200-L212) · [Webhook label](https://github.com/mfts/papermark/blob/ed19717ec02a1ac79aecf5569159aa9d2d869312/pages/settings/incoming-webhooks.tsx#L137-L142) · [Viewer write](https://github.com/mfts/papermark/blob/ed19717ec02a1ac79aecf5569159aa9d2d869312/app/api/views/route.ts#L692-L721) |

Zero diagnostics does not measure coverage. Source/store/sink edges use normalized names and terminal references, so same-named fields can create plausible-looking but unproved cross-path links (packages/graph/src/index.ts:131–163). Neither the edge counts nor the percentages describe actual privacy posture. The scoring denominator removes inapplicable checks (packages/checks/src/index.ts:117–129). Distinguish unknown/unsupported from manually resolved, and qualify every edge by its inference basis.

The local JSON provides structured findings, graph and diagnostics. The emitted ChaiCart HTML contained “0 of 8 applicable checks closed,” the legal disclaimer and human-review items, and contained no script tag. The JSON recorded scanner 0.1.0 and commit 9500c69 (packages/checks/src/report.ts:11–15,130–158,174–181). Hosted exports are thinner and emit the percentage and selected findings without the same check denominator and diagnostics (apps/web/app/api/reports/[id]/route.ts:17–33). HTML escaping, no-store and attachment handling are good. A numeric readiness score can still imply more confidence than the detector warrants. Give both formats a versioned schema, tested commit, explicit scope/unknowns and consistent denominators. Treat local snippets as sensitive even if the hosted worker strips them from stored findings.

### Fix quality

| Check | Merge judgment |
| --- | --- |
| PV-01 redaction | Strongest candidate. The hosted patch is narrowly scoped and leaves the main data path in place. A key-based recursive redactor changes log shape and may strip useful non-plain objects or miss semantically sensitive aliases. Test logger serialization, nested/aliased fields, errors and representative application payloads outside the generated fixture. Package manifest churn in PR #1 is larger than the one added script requires. packages/fixer/src/deterministic.ts:28–43,154–211. |
| PV-02 erasure | Explicit ownership predicates and a transaction make a sound starting point. Hard deletes can remove records subject to retention or leave orphaned external copies; concurrent writes and active sessions need a contract. Mocked predicate tests are not proof of cascade semantics. Require a real Postgres test with two owners, rollback, existing sessions, and dependent records before merge. packages/fixer/src/templates.ts:24–46,169–212. |
| PV-03 export | Authenticated owned reads and selected modeled fields are credible primitives. Real work remains on field minimization, large exports, related third-party information, consistency and external stores. A merged endpoint should have authorization and response-size tests against real data. packages/fixer/src/templates.ts:45–59; packages/fixer/src/deterministic.ts:270–293,377–443. |
| PV-04 consent | Persists a purpose and notice record under an expected signup shape. It changes accepted signup inputs and assumes a supported SQLite migration history. Existing API clients can break. A static notice/version does not establish appropriate notice, legal basis, reconsent or withdrawal. The export-edit path requires exact template agreement. Gate behind app-owner and privacy review. packages/fixer/src/deterministic.ts:448–677. |

The golden fixtures check repeat application on expected inputs and safely reject a number of unsupported patterns. The independent rerun of `corepack pnpm --filter @pravah/fixer test` and `corepack pnpm --filter @pravah/verifier test` passed 13 and 8 tests, respectively. Idempotence is conditional on the supported shapes and evidence. Only PV-01 is demonstrated by a hosted PR. Re-scanning with the same rule and passing tests generated by the patch cannot independently establish behavioral equivalence.

## 3. Architecture

~~~mermaid
flowchart LR
  U["Browser and GitHub user"] --> A["Amplify Gen 3 SSR and Next.js routes<br/>Sydney ap-southeast-2"]
  U <-->|"GitHub OAuth and installation"| G["GitHub App and public ChaiCart"]
  G -->|"Signed installation webhooks"| A
  A -->|"Prisma client engine, WASM compiler<br/>adapter-pg and managed connector"| D["Managed PostgreSQL<br/>Sydney, server connector bypasses RLS"]
  R["Environment-scoped CDK execution role"] -->|"One parameter path"| S["SSM SecureString GitHub App key<br/>Sydney"]
  A --> R
  A -->|"workflow_dispatch, trusted main"| W["GitHub-hosted Actions worker<br/>outside India"]
  W -->|"HMAC claim, reserve and result"| A
  A -->|"Scoped installation grants and verifier check / draft PR"| G
  W -->|"Read checkout and branch push with scoped grant"| G
  W -->|"Bounded verification and clean re-scan"| C["Pinned Node Docker image<br/>network none, non-root, one writable worktree"]
  W -. "Preview AI opt-in only" .-> O["OpenAI via Codex sandbox"]
~~~

Code anchors: apps/web/amplify.jsonc, apps/web/lib/auth.ts, packages/db/prisma/schema.prisma:1–5, packages/db/src/index.ts:22–33, apps/web/next.config.mjs, infra/src/amplify-key-role.ts:17–40, .github/workflows/demo-worker.yml:20–68, worker/src/hosted.ts:22–93, packages/verifier/src/container.ts:9–86. Region and deployed role claims come from checked-in config/runbooks and hosted evidence, not independent AWS account inspection.

### ADR review

| ADR | Judgment and next change |
| --- | --- |
| 0001, records | Keep lightweight ADRs. Add explicit acceptance evidence, owners, and supersession dates so old deployment diagrams cannot masquerade as current runtime. |
| 0002, Mumbai serverless | Durable queues and separated workers are sensible for private jobs. This is a roadmap design under the organization restriction. Start with one durable queue, one bounded worker pool and explicit retries before adding an orchestrator. |
| 0003, GitHub permissions | Repo-level grants, separate hosted read/push/publish scopes and permission rechecks are right. Contents write is repository-wide by token semantics. Verify branch rules outside the application and separate the production GitHub App credentials and installations. |
| 0004, ts-morph | Correct pragmatic choice for TypeScript and project syntax. Improving symbol provenance, route coverage and bounded graph joins matters more than swapping parsers. |
| 0005, Amplify hosting/data | Good low-operations demo choice. Managed credentials and no browser grants are strengths; a bypass-RLS connector makes correctness depend on every server query. Add a tenant-constrained access layer and independent database policies before private access. |
| 0006, public Actions runner | Appropriate for a single public demo and ephemeral execution. Dispatch quotas, queue time, cold setup, disjoint region and repo-controlled dependency metadata make it a poor production queue for private code. Split admission, data fetching and execution boundaries. |
| 0007, deterministic engine | Keep it. Predictable behavior and zero model usage by default are significant strengths. Turn unsupported cases into explicit states and brand each patch with its semantic assumptions. AI requires a separately hardened path. |
| 0009, Sydney constraint | Accept for the demo and disclose accurately. Organization policy is a constraint, not a platform default or a residency promise. Private rollout needs a customer-approved processing geography including workers, support, logs and backups. |
| 0010, Parameter Store key | An exact SecureString path and scoped trust are sound. The key can mint broader grants than each runner receives. Keep build identities separate from runtime signing privileges, exercise rotation and monitor parameter access. |
| 0011, Prisma engine | Good solution for the native engine/ARM packaging failure. Calling it engine-free is shorthand for removal of the native Rust library; the WASM compiler is still a runtime artifact. Keep packaged DB tests and release-time connection/credential smoke. |

### Capacity and operations

These are scenarios, not load-test results. The current allowlist prevents onboarding 10 different hosted repositories already. For scale reasoning, assume one scan per user around a release, plus optional fixes.

| Load | Likely first failure mode |
| --- | --- |
| 10 users | Cold app/DB or GitHub waits dominate perceived latency. A 10-minute claim window can elapse before a queued runner starts, and 15-minute job execution includes setup. Permission refresh and base drift are visible support issues. |
| 100 users/repos | Per-ID concurrency does not cap total runners or per-repo duplication. Bursty scans can compete for Actions concurrency, GitHub API allowance, runner setup, and pooled DB connections. A two-connection cap per warm instance is not a global cap. Result-size rejection becomes normal on graphs like those observed. |
| 1,000 users/repos | Burst dispatch, action quotas, shared per-instance limiters and unbounded historical data become architectural problems. Synchronous publication and unreconciled jobs raise support costs. Enforce global/tenant/repo concurrency, measured backpressure, durable due-job cleanup, pagination and bounded exports before taking this load. |

Known bounds: three scans/user/UTC day under a row lock (actions route:50–63); 10-minute claim, 20-minute result window and 256 KiB result limit (apps/api/src/demo.ts:5–7); 15-minute workflow and per-job concurrency (.github/workflows/demo-worker.yml:28–30); small managed pool (packages/db/src/index.ts:25–27). These are independent clocks, not a measured SLO. The app requests one backend capacity unit. AWS documents Basic's one-BCU ceiling, up to 100 BCU-hours per backend across its branches, and a 1 GiB branch storage pause threshold. The ordinary idle wake-up and a paused backend requiring operator resume are distinct operational states. A green static health response alone does not measure backend capacity. Measure p50/p95 queue wait, claim expiry, time-to-result, connection pressure, cold behavior and output size; check actual account consumption and runner entitlement before opening a pilot. The runbook warns that Basic lacks point-in-time recovery. [AWS pricing and limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html) · [AWS backend capacity](https://docs.aws.amazon.com/amplify/latest/userguide/backend-capacity.html)

Operability is better than the early failed runs suggest. Hosted diagnostics now add a phase and selected sanitized command output; a publication lease, base/head checks and reuse of matching GitHub artifacts support manual recovery. But reservation/result acceptance, dispatch, and recover actions are split across systems. There is no recurring sweeper or durable outbox, end-to-end correlation/SLIs remain thin, and no verified alert or restore exercise was observed. Rollback switches web/config, not database state; dual immutable migration histories and packaged DB validation are good, but protocol changes require coordinated drain and migration compatibility. See docs/DEPLOY.md:47,191–202 and apps/web/lib/hosted-fixes.ts.

## 4. Engineering quality

The scanner → classifier → graph → checks → verifier → fixer split is understandable. TypeScript strictness, Zod at trust boundaries, immutable candidate commits, frozen dependencies and predictable patch restrictions are strengths. Website code mixes local and hosted engines, and verifier dispatch, Git permissions and job lifecycles are spread across packages and route handlers. The large deterministic.ts combines detection, policy, text rewriting and migration construction. Prefer per-check modules with explicit support predicates and semantic contracts. Separate local and hosted publication less by duplicated code and more by explicit policy inputs: worker/src/index.ts and worker/src/hosted.ts currently encode different publication behavior. The placeholder action/ and current setup scripts should be documented as such; there is no evidence to justify removing other modules as dead code.

There are 24 test/spec files by repository file inventory. Coverage includes scanner fixtures, check/render tests, positive/negative deterministic shapes, candidate cleanup, verifier failure paths, Auth.js handling, action origin checks, webhook HMAC, claim/reserve/result, hosted recovery, worker sanitized diagnostics, packaged DB/migration drift, and browser/a11y. File counts and passing tests do not measure branch coverage. Critical gaps are concurrent claims and publication with real DB/GitHub behavior, replay after reinstallation, account revocation with sessions still open, comprehensive tenant cross-access checks, tested restore/rotation, semantic regression against real Prisma data, and measured scanner accuracy outside the seeded fixture. The local browser workflow uses dev credentials and synthetic completion. CI's public ChaiCart smoke validates actual Docker verification but does not repeat authenticated hosted OAuth.

Production dependency audit (registry at review time): three moderate advisories, zero high/critical from this audit. PostCSS [GHSA-fxqj-rqcc-2cmp](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp); minimatch [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4). Trace reachability and patched ranges in the actual build and untrusted-input paths. Do not equate package presence with exploitability or claim absence of vulnerabilities from npm metadata. Run corepack pnpm audit --prod --json with isolated output. The CDK runtime footprint is outside Next SSR; the dependencies worth testing first are Next/Auth, Prisma packaging, ts-morph memory use, and the Codex alpha path. No package should be called unnecessary without an import/build trace.

**Documentation mismatches:** README.md:103 still calls the hosted smoke pending despite scan/fix/PR evidence; carefully distinguish hosted execution from a freshly replayed browser OAuth flow when updating it. ARCHITECTURE.md:7 correctly states Sydney and scope; make its current diagram explicitly show protocol 2, reserve/reconcile and Docker escalation boundaries. ADR 0002 remains labelled Accepted despite its hosted portions being superseded; ADR 0005 says region superseded while already naming Sydney; ADR 0006 describes claim/result but omits publish reservation and underdescribes recovery. docs/PROJECT_DOCUMENTATION.md:138,211–212 mixes roadmap Fargate/API Gateway assumptions into repo/security descriptions. DEPLOY.md:191–202 correctly separates code/schema rollback; promote its protocol and restore caveats into a tested runbook. Keep “benchmark planned” and guardrail planned language. Do not cite fixture outcomes as benchmark quality.

## 5. Security and privacy findings

### Boundary assessment

GitHub OAuth requests limited scope, validates stable account IDs and enumerates accessible installations (apps/web/lib/auth.ts; apps/api/src/github.ts:18–30). Repo grants are narrowed by installation, repository ID and operation; write is rechecked against live collaborator permissions (apps/api/src/github.ts:41–62,75–94). Publication binds a reserved branch, candidate and scanned base and reuses an app-owned check (apps/api/src/github.ts:144–171). The branch rule and deployed installation scope were not independently audited. Headers, owner IDs and token contents were not dumped.

Webhook processing validates the raw HMAC with constant-time comparison after a bounded read (apps/api/src/webhook.ts:11–39). It disconnects on removed/suspended events; no delivery ledger or current-state reconciliation is present. Worker HMAC includes protocol, purpose, kind and ID, with a constant-time comparison (apps/api/src/demo.ts:35–43). DB transition guards and deadlines are material replay controls; a purpose token by itself carries neither issuance expiry nor a request body hash. The environment secret is the authority for every job in that environment. Scope and rotate it accordingly.

The deterministic container runs the pinned Node image with no network, non-root UID/GID, dropped capabilities, read-only root plus one writable worktree, CPU/memory/pid/time controls and explicit env (packages/verifier/src/container.ts:9–86). This is strong defense in depth on a disposable runner, without constituting a multi-tenant sandbox. The public lockfile fetch happens outside that boundary even with hooks disabled (worker/scripts/prepare-hosted-fix.sh:22–33). The separate AI path supplies evidence locations, disables network and approval, and vets the staged diff, but agent file access and model context can include untrusted source. Assume prompt injection will be attempted and require a tested minimum context boundary before private AI fixes (packages/fixer/src/prompt.ts:14–35; packages/fixer/src/agent.ts:38–50).

The SSM role is restricted to the environment and one parameter; logs, revalidation and DB branches have scoped wildcards (infra/src/amplify-key-role.ts:17–40). The server gets the signing PEM on demand. Preview deployment rules and runtime key rotation deserve independent validation. Auth.js enforces the canonical HTTPS origin in production and exposes a narrow session; protected actions compare Origin, validate form bodies and check ownership (apps/web/lib/auth.ts; apps/web/app/api/actions/route.ts:15–49,70–74). The checked direct report/action paths are owner-scoped. The server DB connector bypasses RLS, so application-only tenancy remains a design risk, not a confirmed IDOR. Rate limiting uses per-instance maps; the transactional daily scan cap is separate (apps/web/lib/security.ts:6–19; actions route:50–63).

Stored data includes GitHub account identity, repository/installation IDs, scan commits, extracted classifications and graph edges, file/line findings, fix job/publication metadata and audit events (packages/db/prisma/schema.prisma; worker/src/index.ts:49–66). Account export includes related data and is no-store; deletion cascades app tables. The privacy notice accurately states Sydney, third-party runners, AI opt-in and lack of automatic expiry. GitHub artifacts, platform logs/backups and external processing have separate lifecycle controls. An oversized historical export is read into memory; deletion during an external job does not reverse already-issued external writes. Make deletion and retention a cross-system contract with tested cleanup and explicit exceptions.

### Ranked findings

No demonstrated Critical compromise in the checked scope. High items are release blockers for private deployment. Scenarios describe impact, not live reproductions.

| ID | Severity | Area | Finding and evidence | Failure scenario / impact | Recommended fix | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| H1 | High | Accuracy | Unknown coverage looks closed or inapplicable; Dub replays PV-05 closed while its email SDK receives addresses. packages/checks/src/index.ts:117–129; evaluators/pv-05.ts. | An auditor sees a green processor row and misses a real processor. | Add unknown/unsupported, scope manifest and external annotations, then make closure require affirmative evidence. | 2–3 days |
| H2 | High | Tenant privacy | Managed connector bypasses RLS; owners are checked separately in app queries. packages/db/src/index.ts:22–33; apps/web/lib/scans.ts; ADR 0005. | A future unscoped report/export query discloses a different customer's private code evidence. No such disclosure verified. | Central tenant repository layer, tenant-role integration tests and independent RLS defense where feasible. | 3–5 days |
| H3 | High | Job reliability | Dispatch follows DB commit, per-job concurrency is not admission, and no durable sweeper. apps/web/app/api/actions/route.ts:50–68,96–113; workflow:28–30. | Crash between commit and dispatch strands work; bursts cause claim expiry and repetitive debt. | Durable outbox, global/repo caps, deadline sweeper and correlated metrics. | 3–5 days |
| H4 | High | Patch semantics | Same-engine re-scan and generated fixtures cannot establish erasure/export/consent behavior. packages/fixer/src/templates.ts:24–59,169–212; deterministic.ts:448–677. | Green PR deletes required records, exports excessive fields, or breaks a signup client. | Disable those categories by default outside pilots; require independent DB and API contract tests. | 3–5 days |
| H5 | High | Private worker design | Online lockfile materialization and optional AI context are outside the deterministic verification isolation. worker/scripts/prepare-hosted-fix.sh:22–33; packages/fixer/src/agent.ts:38–50. | A hostile private repository's dependencies or instructions reach an improperly trusted phase; model exposure can occur before code review. | Keep public-only; isolate staging and separate credentials and policy for optional AI; test hostile public fixtures in isolated CI. | 3–5 days |
| M1 | Medium | Abuse | Unsigned traffic shares webhook per-process limiter before verification; other limits are process-local. apps/web/app/api/github/webhook/route.ts:4–6; lib/security.ts:6–19. | Bursty unsolicited calls exhaust the shared window and delay genuine revocations. | Managed edge limits plus authenticated quotas; separate valid delivery capacity. | 1–2 days |
| M2 | Medium | Replay and destructive sync | Signed webhook events have no durable delivery dedupe or current-state reconciliation; disconnect deletes repo rows and cascades history. apps/api/src/webhook.ts:38–55; apps/api/src/index.ts:10; packages/db/prisma/schema.prisma. | A delayed signed removal after a reconnect can remove a restored repository and its scan history. | Record delivery IDs with TTL, reconcile ordering against GitHub state, and separate access revocation from retention deletion. | 1–2 days |
| M3 | Medium | GitHub grants | A repository-scoped contents token is not inherently ref-scoped; rotation and configured branch rules are external. apps/api/src/github.ts:55–62; worker/src/hosted.ts:59–66. | Worker credential compromise puts repository refs outside the intended prefix at risk if rulesets drift. | Audit branch rules, separate Apps, revoke grants after push and monitor issuance and use. | 1–2 days |
| M4 | Medium | Lifecycle | Historical evidence has no automatic expiry; export loads nested data; external cleanup is separate. apps/web/app/privacy/page.tsx; app/api/account/route.ts:9–15. | Long-lived users accumulate stale PII-derived evidence or a large export exhausts memory. | Explicit TTL/hold policy, bounded export, staged deletion with external artifact inventory. | 2–4 days |
| M5 | Medium | Graph / sizing | Name joins inflate edges; worker result has a 256 KiB cap without a useful partial mode. packages/graph/src/index.ts:131–163; apps/api/src/demo.ts:5; worker/src/hosted.ts:69–73. | A real monorepo yields an unreadable map or hard failure rather than prioritized findings. | Provenance-aware bounds, pagination/aggregation, and an explicit partial-results status. | 2–4 days |
| M6 | Medium | Recovery/ops | Publication recovery exists but no demonstrated backup restore or automation for stale jobs. docs/DEPLOY.md:191–202; apps/web/lib/hosted-fixes.ts. | A bad rollout or data error leaves database state incompatible with web rollback, or published GitHub artifacts unrecorded. | Restore rehearsal, protocol compatibility gates, on-call alerts and reconciliation. | 2–3 days |
| M7 | Medium | UX | Actions return isolated HTTP status/text and UI collapses concrete fix causes. apps/web/app/api/actions/route.ts:63–94; apps/web/app/scans/[id]/page.tsx. | User retries stale code or abandons a valid recovery. | Safe reason enum, contextual error card and recovery timing. | 1–2 days |
| L1 | Low | Disclosures | Dashboard and hosted export omit denominator/coverage presented in local reports. apps/web/app/api/reports/[id]/route.ts:17–33; packages/checks/src/report.ts:11–15. | A shared HTML export is read as an assurance statement. | Show counts, scope, version and uncertainty consistently in both reports. | 0.5–1 day |
| L2 | Low | Dependencies/docs | Three moderate production advisories and stale hosted-smoke/protocol language. npm audit above; README.md:103; ADR 0006. | A patchable dependency or incorrect operating guide survives review. | Review upgrades with runtime tests and annotate superseded sections. | 0.5–1 day |

## Resolved since evaluation

- **Phase 1:** Readiness views and reports explain the supported static scope and show the recorded check outcomes. Older hosted scans identify unavailable coverage. PV-05 now detects a Resend recipient built by a helper behind a conditional client (the Dub shape), and processors outside the recognized list are a documented limitation in every report. [Related findings](#ranked-findings)
- **Phase 1:** Fix and scan interfaces show explicit next actions for stale bases, unsupported patches, quota and recovery. Hosted scans retain a bounded, finding-prioritized graph within the worker response limit. The map opens on a finding trace, with a full view available for small graphs.
- **Phase 2 (H4):** Erasure, export and consent fixes (PV-02..PV-04) now also run Pravah-owned behaviour tests, separate from the tests the patch adds. The tests run the patched handler in the verification sandbox against a two-account in-memory Prisma store that enforces foreign keys. They confirm that only the signed-in user's records are deleted, exported or given a consent record, and that signed-out requests are rejected. Only a fix that passes is marked verified. Otherwise, or when the tests did not run, Pravah opens a draft PR labelled "needs human review", gives the reason in the PR body, and posts a neutral `Pravah verifier` check. The dashboard shows the same state. The tests use a model of Prisma, not a real database. The evaluation's real-Postgres cascade, retention and session tests remain open.
- **Phase 2 (M1, M2):** Webhook changes are recorded by GitHub delivery ID in a `WebhookDelivery` ledger in the same transaction as the change, with seven-day retention. A redelivered or replayed delivery is applied once, and a failed change leaves no record, so GitHub can redeliver. Unverified requests and signed deliveries now have separate rate-limit budgets, so unsolicited traffic cannot delay a genuine revocation. Limits remain per process; managed edge limits and reconciliation against current GitHub state remain open.

## 6. Strengths, priorities and two-week plan

### Strengths

- The clean candidate verification checkout, local dependency freeze, Docker isolation and no auto-merge establish a meaningful review gate.
- GitHub publication binds the evidence base and candidate identity. Leases, generation checks and matching artifact reuse are stronger than a simple retry loop.
- The hosted public allowlist and per-operation token grants show real judgment about scope.
- Explicit SDK validation, escaped report output, packaged DB checks and exercise of a real public ChaiCart checkout are substantive engineering.
- Small data-handling surface, no browser DB grants, an unusually explicit residency notice and self-hosted UI assets.

### Top 10 by impact per effort

1. Put scope and unknown coverage beside every readiness score and export.
2. Gate erasure, export and consent in every pilot until independent behavior tests pass.
3. Make stale base, unsupported fix, quota and recovery states actionable in the dashboard.
4. Validate real repository permission and branch rules, then exercise key and token rotation.
5. Build a small independently labelled scanner corpus, starting with Dub and Papermark.
6. Bound graph/results and default to finding-centered traces.
7. Store and deduplicate webhook deliveries and isolate valid delivery capacity.
8. Add a durable job outbox, admission limits, deadline sweeper and correlation IDs.
9. Test two-tenant isolation and add a tenant-constrained data-access layer with database defense in depth.
10. Set retention and export limits and rehearse restore, rollback and deletion.

### Two-week roadmap

Two weeks can make a disciplined early pilot possible. It cannot establish legal certification or safe unrestricted private-repository operation. Assume at least two engineers and available security/privacy review.

| Time | Work | Exit criteria |
| --- | --- | --- |
| Days 1–2 | Narrow the marketed and UI scope, remove false certainty, gate risky fixes, expose safe failure reasons. Verify branch rules, grants and credential rotation paths. | New users can explain the allowlist, score denominator, failed action and human review requirement before running a job. |
| Days 3–5 | Label a small independent corpus and add positive/negative cases for observed misses, inferred graph joins and report quality. Cap output and put findings first. | Reproducible per-check metrics with examples. Oversize inputs produce explicit partial results, and no unsupported path can display as definitively closed. |
| Days 6–8 | Implement durable dispatch/outbox, admission caps, stale-job reconciliation, delivery dedupe and isolated abuse limits. Run fixed synthetic load at 10, 100 and 1,000 admission requests. | Measured queue/result percentiles, controlled throttling, worker loss recovers, and alerts fire on synthetic faults. No live customer traffic for load testing. |
| Days 9–10 | Exercise tenant isolation, real-DB patch contracts, backup/restore and deletion. Record operating limits, retention and region gates. | Read-only pilot go/no-go signed by owners. Private data and high-impact automatic repairs stay disabled until isolation, legal and operational gates pass. |
