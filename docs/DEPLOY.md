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

To verify the deployment package locally, run `(cd apps/web && npx --yes @aws-amplifygen3/adapter-nextjs@1.1.0)` after the workspace build. CI mounts the resulting compute bundle in a Node.js 24 container and requires `GET /api/health/db` to return 204 against disposable PostgreSQL without a packaged native Prisma query engine. [Prisma engine decision](adr/0011-prisma-client-engine-on-amplify.md)

## 2. Prepare the GitHub demo

1. Use the **public** ChaiCart repository listed in [the hosted demo config](../apps/web/lib/hosted-demo-config.ts). Keep its default branch protected and its fixture, migration baseline, verifier test command and lockfile current. If you run a fork of Pravah with its own public demo, update the checked-in repository name, numeric ID and worker workflow repository before deploying. Obtain the ID with `gh api repos/OWNER/REPOSITORY --jq .id`.
2. Create and install the GitHub App as described in [GITHUB_APP_SETUP.md](GITHUB_APP_SETUP.md), selecting only ChaiCart. Use separate app registrations for testing and production if you need both sets of callbacks and webhooks active simultaneously. Set the real callback, setup, and webhook URLs after you have each Amplify URL.
3. Create a fine-grained GitHub token for the **Pravah workflow repository only**, with **Actions: Read and write** and an expiry after judging. This credential dispatches the trusted workflow. Preserve the Pravah GitHub App's existing repository permissions. Standard hosted runners are free when the workflow repository itself is public. For a private workflow repository, check its GitHub usage allowance before enabling jobs. [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)
4. Create GitHub environments `pravah-demo-preview`, `pravah-demo-production`, and `pravah-judging` in the **Pravah** repository. Restrict deployments to `main`. For the two demo environments set `PRAVAH_DEMO_REPO`. Set `PRAVAH_WORKER_SECRET` as an environment secret, using a different random value in each environment. Use at least 32 random bytes for matching Amplify worker and health secrets.
5. Production uses the deterministic fix engine and runs without model credentials. Preview uses the same default. To opt in to AI fixes in preview, use a dedicated OpenAI project and a service-account key with project limits. In `pravah-demo-preview`, set `PRAVAH_FIX_ENGINE=ai`, `PRAVAH_FIX_PROVIDER=openai`, and `PRAVAH_FIX_MODEL` to the approved model ID. Store the key there as the optional `PRAVAH_DEMO_OPENAI_API_KEY` secret. [OpenAI project and API key limits](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

Hosted deterministic verification uses the digest-pinned Node 22 Bookworm image in `packages/verifier/src/container.ts`. The workflow primes dependencies from the public ChaiCart lockfile with install scripts disabled. The embedded fixture supplies the matching Prisma binaries. The candidate installs offline from its own lockfile with lifecycle scripts disabled. When public ChaiCart lacks a test script, the deterministic patch adds a command that runs the root-level tests, including the generated regression test. Typecheck runs Prisma generation inside the container, followed by tests. The verifier re-scans a separate clean checkout of the candidate commit in its own container. Each container has networking disabled, runs as the unprivileged runner UID, and receives only its worktree as a writable runner mount. It receives no worker or GitHub credentials. Limits are two CPUs, 4 GiB of memory, 256 processes, and the remaining time in the seven-minute fix budget.

The hosted worker installs Codex CLI `0.173.0-alpha.4.1` only when the effective engine is AI. Its sandbox probe must pass before the worker starts. The deterministic CI smoke test shallow-clones public ChaiCart and uses the same setup script, scan input, fix entry point, and Docker verifier as the hosted worker. Worker logs report the failed phase and, for command failures, the command, exit code, and allowlisted diagnostics from its output tail.

## 3. Configure staging and deploy

Run the monorepo deploy from the repository root. `--filter apps/web` selects `apps/web/amplify.jsonc` and the web build directory. This app's deployment reads `migrations/` relative to the uploaded repository root. Use `<14-digit UTC timestamp>_<description>.sql` filenames and keep the `backend` block in the web config. An environment with an existing URL can proceed directly to the key setup below. For a fresh environment without a URL, run the bootstrap once and save the **Visit** URL from the CLI. The landing page may be public during bootstrap. [Deploy CLI](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/deploy.html)

```bash
aws amplifygen3 deploy --app pravah --filter apps/web --env preview
aws amplifygen3 migration list --app pravah --env preview
aws amplifygen3 db lint --app pravah --env preview
```

After every deploy, run `migration list` from the repository root for the deployed environment. The baseline `20261205000000_pravah`, `20261205000200_fix_engine`, and any later migrations in the checkout must show as applied, with zero pending. If the baseline is missing or the output shows zero applied, inspect the deployment's migration step before continuing. [Migration list CLI](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/migration/list.html)

When changing the Prisma data model, add matching forward migrations to `packages/db/prisma/migrations/` and `migrations/`. CI runs `pnpm --filter @pravah/db check:migrations` and compares each history with `schema.prisma`. To run it locally, set `PRAVAH_MIGRATION_SHADOW_URL` to a disposable PostgreSQL database on a test server with the `anon`, `authenticated`, and `service_role` roles. Prisma resets the shadow database during the check.

### Store the GitHub App PEM

Gen 3 applies the 4,096-byte limit at deployment time to the names and values of an environment’s merged variables, including secrets and values from connected integrations. The CLI masks secret values. The Gen 3 secret-file flags ingest dotenv values into bindings, and the dedicated `BACKEND` scope serves managed backend configuration. The Next.js server reads the signing key from a Sydney Parameter Store `SecureString` on demand. [Amplify variable limits](https://docs.aws.amazon.com/amplify/latest/userguide/environment-variables.html) · [Custom integrations](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-custom.html)

Set `PEM_PATH` to the absolute path of the original GitHub App PEM outside the checkout. Use the PEM for this environment’s GitHub App. Use a CLI identity authorized to provision the Sydney parameter and execution role and to pass that role to Amplify. The read-only commands check account access. If they return `AccessDenied`, resolve the policy before continuing.

```bash
export AWS_REGION=ap-southeast-2 AWS_DEFAULT_REGION=ap-southeast-2
ENV_NAME=preview
PEM_PATH=/absolute/path/outside-the-repo/pravah-preview.pem
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
STACK_NAME="pravah-amplify-key-role-$ENV_NAME"
PARAMETER_NAME="/pravah/$ENV_NAME/github-app-private-key"

aws ssm describe-parameters --max-results 1 --no-paginate --query 'length(Parameters)' --output text
aws ssm put-parameter --name "$PARAMETER_NAME" --type SecureString --tier Standard \
  --value "file://$PEM_PATH" --query Version --output text
aws ssm get-parameter --name "$PARAMETER_NAME" --with-decryption --query Parameter.Type --output text

pnpm --filter @pravah/infra synth:amplify-key-role "$ACCOUNT_ID" "$ENV_NAME"
aws cloudformation deploy --stack-name "$STACK_NAME" \
  --template-file "infra/cdk.out/$STACK_NAME.template.json" --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset
ROLE_ARN=$(aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
  --query 'Stacks[0].Outputs[?OutputKey==`RoleArn`].OutputValue | [0]' --output text)
aws amplifygen3 env get --app pravah --env "$ENV_NAME" --output json \
  --query '{Role:EnvironmentRoleArn,Mode:EnvironmentRolePermissionMode}'
aws amplifygen3 env edit --app pravah --env "$ENV_NAME" --role-arn "$ROLE_ARN" --role-permissions-mode full
aws amplifygen3 env get --app pravah --env "$ENV_NAME" --output json \
  --query '{Role:EnvironmentRoleArn,Mode:EnvironmentRolePermissionMode}'
```

Record the first role and mode for rollback. Confirm the second output shows the CDK role ARN and `FULL`. The replacement role allows `ssm:GetParameter` for one exact path and the Gen 3 permissions required by this app. Supply the role ARN and permission mode together. [Execution role decision](adr/0010-sydney-github-app-key.md) · [Amplify execution roles](https://docs.aws.amazon.com/amplify/latest/userguide/add-IAM-roles.html)

### Set the remaining bindings

Keep the six existing Amplify secrets on preview. For a fresh environment, set them at the hidden CLI prompts. Use the GitHub App’s webhook and OAuth client secrets, an independent Auth.js secret of at least 32 random bytes, the workflow dispatch token, the matching demo worker secret and the matching judging health secret.

```bash
aws amplifygen3 var set GITHUB_WEBHOOK_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_CLIENT_ID --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_CLIENT_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set AUTH_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_DISPATCH_TOKEN --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_WORKER_SECRET --secret --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_HEALTH_SECRET --secret --app pravah --env "$ENV_NAME"
```

Set the App’s public numeric ID, OAuth client ID and slug for this environment. Use its stable HTTPS origin for Auth.js and the worker. The hosted demo allowlist and workflow repository are checked in, Amplify selects hosted job mode automatically, and the privacy page can use the published maintainer contact. [Auth.js deployment documentation](https://authjs.dev/getting-started/deployment)

```bash
APP_ID=your_numeric_github_app_id
CLIENT_ID=your_github_app_oauth_client_id
APP_SLUG=your_github_app_slug
SITE_URL=$(aws amplifygen3 env get --app pravah --env "$ENV_NAME" --query Url --output text)
aws amplifygen3 var set AUTH_URL "$SITE_URL" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_APP_ID "$APP_ID" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_CLIENT_ID "$CLIENT_ID" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_APP_SLUG "$APP_SLUG" --app pravah --env "$ENV_NAME"
```

On an existing environment, remove the old bindings that appear in the masked inventory. Keep `PRAVAH_DEMO_REPO` in the GitHub Actions demo environment, which reads it separately.

```bash
BOUND_VARS=$(aws amplifygen3 var list --app pravah --env "$ENV_NAME" --output text) || exit 1
BOUND_KEYS=$(cut -d= -f1 <<< "$BOUND_VARS")
for KEY in GITHUB_APP_PRIVATE_KEY PRAVAH_JOB_MODE PRAVAH_DEMO_REPO PRAVAH_DEMO_REPO_ID PRAVAH_WORKFLOW_REPO PRAVAH_PRIVACY_EMAIL; do
  if grep -Fxq "$KEY" <<< "$BOUND_KEYS"; then
    aws amplifygen3 var unset "$KEY" --app pravah --env "$ENV_NAME" || exit 1
  fi
done
aws amplifygen3 var list --all --app pravah --env "$ENV_NAME"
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

Deploy from the merged release for these values to take effect. Use the stable environment URL for OAuth and the worker. Individual PR preview URLs are for UI review and are not registered for OAuth or job callbacks.

```bash
aws amplifygen3 deploy --app pravah --filter apps/web --env preview
aws amplifygen3 migration list --app pravah --env preview
```

Sign in and run a ChaiCart scan and a verified fix to exercise the runtime parameter read. To rotate the key later, generate a new PEM for the same GitHub App and repeat `ssm put-parameter` with `--overwrite`. Confirm the hosted jobs work before revoking the previous key. Keep any key required by an active rollback deployment valid until that deployment leaves the rollback window.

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

Use sampled logs and short CloudWatch retention. Use GitHub run status and Pravah’s job record for worker diagnosis. Claim tickets expire ten minutes after queueing. The runner has fifteen minutes overall, the fixer has seven minutes, and a result has a 256 KiB body limit. The dashboard shows a job as interrupted when its claim or running window expires. **Recover fix** queues a replacement when the job expired before reserving publication. For a reserved publication, it checks the branch and its recorded commit, reuses a matching verifier check and PR, and completes missing publication steps. A replacement attempt is available when the previous push grant has expired and the reserved branch is absent. A changed branch or scanned base requires a fresh scan. GitHub write access is checked at queueing and again at each publication step.

The worker and web app share demo-job protocol 2. Pause new hosted jobs and drain any active worker runs before switching the workflow and deploying the matching web revision. Claims and results signed for the other protocol are rejected before accessing jobs. Drain pending publication attempts before rollback, and restore the compatible workflow revision if you roll back to a web deployment that predates protocol 2. The previous Prisma client can still read failed jobs because the existing job statuses are preserved.

For a failed hosted scan, use the worker step's diagnostic to identify whether it failed before the claim, during the scan, or when submitting the result. A claim HTTP 401 means the preview rejected worker authorization. Confirm that GitHub's `pravah-demo-preview` environment and the deployed Amplify preview use the same `PRAVAH_WORKER_SECRET`, with scope `ALL` in Amplify. Deploy preview again after changing an Amplify binding, then queue a fresh scan from the dashboard. Claims expire ten minutes after the scan is queued.

```bash
aws amplifygen3 logs-config edit --app pravah --env production --access-log-cwl-sampling-rate 5
aws amplifygen3 logs get --app pravah --env production --since 30m
aws amplifygen3 logs get --app pravah --env production --log-type deployment -d "$DEPLOYMENT_ID"
aws amplifygen3 rollback --app pravah --env production
```

Rollback switches the web deployment and its captured configuration. It leaves PostgreSQL migrations in place. Prefer a forward migration for schema problems, and a fresh deploy after secret rotation. Keep an independent, approved backup plan for persistent data because Basic lacks point-in-time recovery.
