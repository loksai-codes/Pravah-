# Deploy Pravah on AWS Amplify Gen 3

Run these steps after the deployment changes merge into `main`. The worker workflow must already exist on the default branch. AWS Amplify Basic hosts the dashboard and PostgreSQL in Sydney, Australia (`ap-southeast-2`), the only region the account's organization policy permits for Amplify. GitHub-hosted workers handle public demo source outside India. [Region decision](adr/0009-sydney-region-due-to-org-policy.md)

## 1. Preflight

Use Bash, Node.js 22.12 or later, the pnpm version pinned at the workspace root, Docker, and a current [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) that recognizes `amplifygen3`. The Gen 3 reference is available for AWS CLI 2.43.2. If the CLI returns `invalid choice`, update it before continuing. Confirm the selected AWS account uses the **Basic** plan in the Amplify console. The account-wide quotas include your other apps. [Gen 3 CLI reference](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/)

```bash
export AWS_REGION=ap-southeast-2 AWS_DEFAULT_REGION=ap-southeast-2
aws amplifygen3 app list
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

Run commands from the repository root unless indicated. If an app named `pravah` already exists, verify it is yours before selecting it. If you choose a different name, update `apps/web/amplify.jsonc` and the `--app` arguments below.

## 2. Prepare the GitHub demo

1. Create a **public** ChaiCart repository from the contents of `demo/chaicart`, with a committed lockfile and the default branch protected. If it already exists, update it to the current fixture so it has the migration baseline and verifier test command. Record its exact `OWNER/REPOSITORY` and numeric ID. You can obtain the ID with `gh api repos/OWNER/REPOSITORY --jq .id`.
2. Create and install the GitHub App as described in [GITHUB_APP_SETUP.md](GITHUB_APP_SETUP.md), selecting only ChaiCart. Use separate app registrations for testing and production if you need both sets of callbacks and webhooks active simultaneously. Set the real callback, setup, and webhook URLs after you have each Amplify URL.
3. Create a fine-grained GitHub token for the **Pravah workflow repository only**, with **Actions: Read and write** and an expiry after judging. This credential dispatches the trusted workflow. Preserve the Pravah GitHub App's existing repository permissions. Standard hosted runners are free when the workflow repository itself is public. For a private workflow repository, check its GitHub usage allowance before enabling jobs. [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)
4. Create GitHub environments `pravah-demo-preview`, `pravah-demo-production`, and `pravah-judging` in the **Pravah** repository. Restrict deployments to `main`. For the two demo environments set `PRAVAH_DEMO_REPO`. Set `PRAVAH_WORKER_SECRET` as an environment secret, using a different random value in each environment. Use at least 32 random bytes for matching Amplify worker and health secrets.
5. Production uses the deterministic fix engine and runs without model credentials. Preview uses the same default. To opt in to AI fixes in preview, use a dedicated OpenAI project and a service-account key with project limits. In `pravah-demo-preview`, set `PRAVAH_FIX_ENGINE=ai`, `PRAVAH_FIX_PROVIDER=openai`, and `PRAVAH_FIX_MODEL` to the approved model ID. Store the key there as the optional `PRAVAH_DEMO_OPENAI_API_KEY` secret. [OpenAI project and API key limits](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

## 3. Bootstrap staging and set secrets

Run the monorepo deploy from the repository root. `--filter apps/web` selects `apps/web/amplify.jsonc` and the web build directory. This app's deployment reads `migrations/` relative to the uploaded repository root. Use `<14-digit UTC timestamp>_<description>.sql` filenames and keep the `backend` block in the web config. Save the **Visit** URL from the CLI. The bootstrap landing page may be public while sign-in and job operations are still being configured. [Deploy CLI](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/deploy.html) · [Deployment metadata](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3-api/get-deployment.html)

```bash
aws amplifygen3 deploy --app pravah --filter apps/web --env preview
aws amplifygen3 migration list --app pravah --env preview
aws amplifygen3 db lint --app pravah --env preview
```

After every deploy, run `migration list` from the repository root for the deployed environment. The baseline `20261205000000_pravah`, `20261205000200_fix_engine`, and any later migrations in the checkout must show as applied, with zero pending. If the baseline is missing or the output shows zero applied, inspect the deployment's migration step before continuing. [Migration list CLI](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/migration/list.html)

When changing the Prisma schema, add matching forward migrations to `packages/db/prisma/migrations/` and `migrations/`. CI runs `pnpm --filter @pravah/db check:migrations` and compares each history with `schema.prisma`. To run it locally, set `PRAVAH_MIGRATION_SHADOW_URL` to a disposable PostgreSQL database on a test server with the `anon`, `authenticated`, and `service_role` roles. Prisma resets the shadow database during the check.

For each environment, set the nine application secrets below at the hidden CLI prompts. Use `preview` first and repeat with `production` before the production release. The GitHub App supplies `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Set `GITHUB_WEBHOOK_SECRET` to the value configured on that App. Generate an independent `AUTH_SECRET` of at least 32 random bytes for Auth.js sessions. Use the workflow dispatch token for `PRAVAH_DISPATCH_TOKEN`, the matching demo worker secret for `PRAVAH_WORKER_SECRET`, and the matching judging health secret for `PRAVAH_HEALTH_SECRET`.

Use the application scope, which makes the values available to trusted builds and the Next.js server runtime. For a multiline private key, pipe the original PEM file from outside the repo, or paste a single line with escaped newlines.

```bash
ENV_NAME=preview
aws amplifygen3 var set GITHUB_APP_ID --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_APP_PRIVATE_KEY --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_WEBHOOK_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_CLIENT_ID --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_CLIENT_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set AUTH_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_DISPATCH_TOKEN --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_WORKER_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_HEALTH_SECRET --secret --app pravah --env "$ENV_NAME"
```

The hosted web runtime reads its secrets from Amplify. The GitHub demo environments supply the worker's shared secret and, for explicitly enabled preview AI fixes, the optional demo key. `OPENAI_API_KEY` can be omitted from Amplify and the worker. Keep the GitHub App PEM outside the repository. To supply it from a file:

```bash
aws amplifygen3 var set GITHUB_APP_PRIVATE_KEY --secret --app pravah --env "$ENV_NAME" < "$PEM_PATH"
```

Set the seven ordinary runtime variables. Use the stable HTTPS origin for `SITE_URL`, without a trailing slash or path. In production, Pravah requires `AUTH_URL`. Auth.js trusts this configured origin and uses it in OAuth callbacks and redirects behind Amplify. `AUTH_TRUST_HOST` may be omitted. Set `APP_SLUG` to the GitHub App slug, `PRIVACY_EMAIL` to a monitored contact, `CHAI_REPO` and `CHAI_ID` to the allowlisted repository name and numeric ID from section 2, and `WORKFLOW_REPO` to the `OWNER/REPOSITORY` that runs the demo workflow. [Auth.js deployment documentation](https://authjs.dev/getting-started/deployment)

```bash
aws amplifygen3 var set AUTH_URL "$SITE_URL" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_APP_SLUG "$APP_SLUG" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_PRIVACY_EMAIL "$PRIVACY_EMAIL" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_JOB_MODE github --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_DEMO_REPO "$CHAI_REPO" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_DEMO_REPO_ID "$CHAI_ID" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_WORKFLOW_REPO "$WORKFLOW_REPO" --app pravah --env "$ENV_NAME"
```

Amplify supplies `AMPLIFY_BACKEND_BRANCH_ARN` and `AMPLIFY_ENVIRONMENT_NAME` automatically. The deployed app uses Amplify’s PostgreSQL connector. `DATABASE_URL` is only for local Prisma workflows.

Set the matching GitHub demo environment variable `PRAVAH_SITE_URL` to this exact origin and `PRAVAH_WORKER_SECRET` to the same environment-specific secret. In that environment’s GitHub App registration, set:

| GitHub App setting | Value |
| --- | --- |
| Homepage | `$SITE_URL` |
| OAuth callback | `$SITE_URL/api/auth/callback/github` |
| Setup URL | `$SITE_URL/github/setup` |
| Active webhook URL | `$SITE_URL/api/github/webhook` |
| Webhook secret | Same secret as `GITHUB_WEBHOOK_SECRET` in this Amplify environment |

Repeat the staging deployment for these values to take effect. Use the stable environment URL for OAuth and the worker. Individual PR preview URLs are for UI review and are not registered for OAuth or job callbacks.

```bash
aws amplifygen3 deploy --app pravah --filter apps/web --env preview
aws amplifygen3 migration list --app pravah --env preview
```

## 4. Enable CI and publish production

Mark GitHub CI as required for PRs. Connect the repo in Amplify, restrict previews to trusted same-repository PRs from `main` or `codex/*`, and disable push deploys. GitHub CI runs local checks and a seeded Playwright browser test. Amplify runs the actual adapter packaging, deploy and migrations.

```bash
aws amplifygen3 app edit --app pravah --git "$GIT_REPO_URL" --git-branch main
aws amplifygen3 env edit --app pravah --env production --deploy-on-push disable --deploy-on-pull-request disable --deploy-on-fork-pull-request disable
aws amplifygen3 env edit --app pravah --env preview --git-branch main --git-branch 'codex/*' --deploy-on-push disable --deploy-on-pull-request enable --deploy-on-fork-pull-request disable --auto-promote disable
```

Disabling auto-promotion keeps PR builds from replacing the stable staging deployment. If a new staging release needs to become stable, select its exact deployment ID and promote it:

```bash
aws amplifygen3 deployment list --app pravah --env preview
aws amplifygen3 deployment promote --app pravah --env preview --id "$PREVIEW_DEPLOYMENT_ID"
```

After staging passes, perform the initial production release to obtain its exact public URL. Repeat the secret, runtime variable, GitHub App, and GitHub environment steps from section 3 for `production`, then redeploy production so the configuration applies.

```bash
aws amplifygen3 deploy --app pravah --filter apps/web --env production
aws amplifygen3 migration list --app pravah --env production
aws amplifygen3 db lint --app pravah --env production
```

## 5. Pre-judging checklist

Run this before judging starts after Jan 15, then recheck during the judging window.

- [ ] Open the public production URL in a signed-out browser. Confirm the landing page and privacy page load and production is on the intended deployment.
- [ ] Request `GET /health` without credentials. Expect an empty `204` for web liveness even when PostgreSQL is unavailable.
- [ ] In GitHub’s `pravah-judging` environment set `PRAVAH_SITE_URL` and the matching production `PRAVAH_HEALTH_SECRET`. Run the **Judging database health** workflow manually. Confirm success and check that the daily 03:23 UTC schedule remains enabled. GitHub can delay scheduled jobs and disables schedules on inactive public repositories after 60 days.
- [ ] Check Amplify Usage in the console for shared build/runtime compute, delivery, backend compute, and storage headroom. Check the separate CloudWatch allowance. If optional AI mode is enabled, check OpenAI demo project usage. If the database paused from inactivity, resume it and repeat the health check.
- [ ] Sign in with a GitHub user who has push access to public ChaiCart. Connect it, run a scan, inspect the map and reports, trigger Fix, and verify the PR and check run on GitHub. Confirm the webhook has a successful recent delivery. Confirm a non-allowlisted repo cannot run a hosted job.
- [ ] Record the active deployment ID and smoke-test results. Leave the app on Basic.

```bash
aws amplifygen3 app get --app pravah
aws amplifygen3 deployment list --app pravah --env production
aws amplifygen3 backend resume --app pravah # only if inactive and paused
```

The keep-alive workflow calls `GET /api/health/db` with `Authorization: Bearer <PRAVAH_HEALTH_SECRET>`. The route returns an empty `204` when PostgreSQL answers `SELECT 1`, `401` for missing or invalid credentials, and `503` if the query fails. Both health routes send `Cache-Control: no-store`.

## Logs and rollback

Use sampled logs and short CloudWatch retention. Use GitHub run status and Pravah’s job record for worker diagnosis. Claim tickets expire ten minutes after queueing. The runner has fifteen minutes overall, the fixer has seven minutes, and a result has a 256 KiB body limit. The dashboard shows a job as interrupted when its claim or running window expires. **Recover fix** checks the reserved branch and its recorded commit, reuses a matching verifier check and PR, and completes missing publication steps. A replacement attempt is available when the previous push grant has expired and the reserved branch is absent. A changed branch or scanned base requires a fresh scan. GitHub write access is checked at queueing and again at each publication step.

The worker and web app share demo-job protocol 2. Pause new hosted jobs and drain any active worker runs before switching the workflow and deploying the matching web revision. Claims and results signed for the other protocol are rejected before accessing jobs. Drain pending publication attempts before rollback, and restore the compatible workflow revision if you roll back to a web deployment that predates protocol 2. The previous Prisma client can still read failed jobs because the existing job statuses are preserved.

```bash
aws amplifygen3 logs-config edit --app pravah --env production --access-log-cwl-sampling-rate 5
aws amplifygen3 logs get --app pravah --env production --since 30m
aws amplifygen3 logs get --app pravah --env production --log-type deployment -d "$DEPLOYMENT_ID"
aws amplifygen3 rollback --app pravah --env production
```

Rollback switches the web deployment and its captured configuration. It leaves PostgreSQL migrations in place. Prefer a forward migration for schema problems, and a fresh deploy after secret rotation. Keep an independent, approved backup plan for persistent data because Basic lacks point-in-time recovery.
