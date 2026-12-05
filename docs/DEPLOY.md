# Deploy Pravah on AWS Amplify Gen 3

Run these steps yourself after Milestone 6 is approved and merged into `main`. The worker workflow must already exist on the default branch. The dashboard uses AWS Amplify Basic in Mumbai. GitHub-hosted workers handle public demo source outside India.

## 1. Preflight

Use Bash, Node.js 22.12 or later, the pnpm version pinned at the workspace root, Docker, and a current [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) that recognizes `amplifygen3`. The Gen 3 reference is available for AWS CLI 2.43.2. If the CLI returns `invalid choice`, update it before continuing. Confirm the selected AWS account uses the **Basic** plan in the Amplify console. The account-wide quotas include your other apps. [Gen 3 CLI reference](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/)

```bash
export AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1
aws amplifygen3 app list
pnpm install --frozen-lockfile
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

Run commands from the repository root unless indicated. If an app named `pravah` already exists, verify it is yours before selecting it. If you choose a different name, update `apps/web/amplify.jsonc` and the `--app` arguments below.

## 2. Prepare the GitHub demo

1. Create a **public** ChaiCart repository from the contents of `demo/chaicart`, with a committed lockfile and the default branch protected. Record its exact `OWNER/REPOSITORY` and numeric ID. You can obtain the ID with `gh api repos/OWNER/REPOSITORY --jq .id`.
2. Create and install the GitHub App as described in [GITHUB_APP_SETUP.md](GITHUB_APP_SETUP.md), selecting only ChaiCart. Use separate app registrations for testing and production if you need both sets of callbacks and webhooks active simultaneously. Set the real callback, setup, and webhook URLs after you have each Amplify URL.
3. Create a fine-grained GitHub token for the **Pravah workflow repository only**, with **Actions: Read and write** and an expiry after judging. This credential dispatches the trusted workflow. Preserve the Pravah GitHub App's existing repository permissions. Standard hosted runners are free when the workflow repository itself is public. For a private workflow repository, check its GitHub usage allowance before enabling jobs. [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage)
4. Create GitHub environments `pravah-demo-preview`, `pravah-demo-production`, and `pravah-judging` in the **Pravah** repository. Restrict deployments to `main`. For the two demo environments set variables `PRAVAH_DEMO_REPO` and `PRAVAH_FIX_MODEL`. Set `PRAVAH_WORKER_SECRET` as an environment secret, using a different random value in each environment. Use at least 32 random bytes for matching Amplify worker and health secrets.
5. In the OpenAI API platform, create a dedicated demo project and service-account API key. In the project’s **Limits**, set a small monthly spend limit and turn on **Enforce a hard limit**. Restrict model access to the model used by the workflow. If your project offers a per-key hard limit, set it on the demo key as well. Enforcement has a delay, so set the cap below your maximum acceptable spend. Add this key only as the GitHub environment secret `PRAVAH_DEMO_OPENAI_API_KEY` for the demo worker. Do not enable fixes until hard enforcement is available. [OpenAI project and API key limits](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform)

## 3. Bootstrap staging and set secrets

Create the app and stage its first SQL migration with the documented monorepo deploy. Save the **Visit** URL from the CLI. The bootstrap landing page may be public while sign-in and job operations are still being configured.

```bash
aws amplifygen3 deploy --filter apps/web --env preview
aws amplifygen3 migration list --app pravah --env preview
aws amplifygen3 db lint --app pravah --env preview
```

For each environment, set the following values at the hidden CLI prompts. Use `preview` here first and repeat with `production` before the production release. For a multiline private key, pipe the original PEM file from outside the repo, or paste a single line with escaped newlines. The Gen 3 secret command defaults to the application scope, which is available to trusted builds and server runtime.

```bash
ENV_NAME=preview
aws amplifygen3 var set OPENAI_API_KEY --secret --app pravah --env "$ENV_NAME"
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

The hosted GitHub workflow uses the separate demo model key from step 2. The Amplify `OPENAI_API_KEY` is reserved for server-side use and the demo runner never reads it. Keep the GitHub App PEM outside the repository. For example, to set it from a file instead of the interactive command above:

```bash
aws amplifygen3 var set GITHUB_APP_PRIVATE_KEY --secret --app pravah --env "$ENV_NAME" < "$PEM_PATH"
```

Set the ordinary runtime variables. Fill the shell variables with verified URLs and IDs first.

```bash
aws amplifygen3 var set AUTH_URL "$SITE_URL" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set GITHUB_APP_SLUG "$APP_SLUG" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_PRIVACY_EMAIL "$PRIVACY_EMAIL" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_JOB_MODE github --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_DEMO_REPO "$CHAI_REPO" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_DEMO_REPO_ID "$CHAI_ID" --app pravah --env "$ENV_NAME"
aws amplifygen3 var set PRAVAH_WORKFLOW_REPO "$WORKFLOW_REPO" --app pravah --env "$ENV_NAME"
```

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
aws amplifygen3 deploy --filter apps/web --env preview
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
aws amplifygen3 deploy --filter apps/web --env production
aws amplifygen3 migration list --app pravah --env production
aws amplifygen3 db lint --app pravah --env production
```

## 5. Pre-judging checklist

Run this before judging starts after Jan 15, then recheck during the judging window.

- [ ] Open the public production URL in a signed-out browser. Confirm the landing page and privacy page load and production is on the intended deployment.
- [ ] In GitHub’s `pravah-judging` environment set `PRAVAH_SITE_URL` and the matching production `PRAVAH_HEALTH_SECRET`. Run the **Judging database health** workflow manually. Confirm success and check that the daily 03:23 UTC schedule remains enabled. GitHub can delay scheduled jobs and disables schedules on inactive public repositories after 60 days.
- [ ] Check Amplify Usage in the console for shared build/runtime compute, delivery, backend compute, and storage headroom. Check the separate CloudWatch allowance and OpenAI demo project usage. If the database paused from inactivity, resume it and repeat the health check.
- [ ] Sign in with a GitHub user who has push access to public ChaiCart. Connect it, run a scan, inspect the map and reports, trigger Fix, and verify the PR and check run on GitHub. Confirm the webhook has a successful recent delivery. Confirm a non-allowlisted repo cannot run a hosted job.
- [ ] Record the active deployment ID and smoke-test results. Leave the app on Basic.

```bash
aws amplifygen3 app get --app pravah
aws amplifygen3 deployment list --app pravah --env production
aws amplifygen3 backend resume --app pravah # only if inactive and paused
```

## Logs and rollback

Use sampled logs and short CloudWatch retention. Use GitHub run status and Pravah’s job record for worker diagnosis. Claim tickets expire ten minutes after queueing. The runner has fifteen minutes overall, the fixer has seven minutes, and a result has a 256 KiB body limit. Expired jobs show as failed. If a run stopped after a branch push, review matching PRs and branches before retrying.

```bash
aws amplifygen3 logs-config edit --app pravah --env production --access-log-cwl-sampling-rate 5
aws amplifygen3 logs get --app pravah --env production --since 30m
aws amplifygen3 logs get --app pravah --env production --log-type deployment -d "$DEPLOYMENT_ID"
aws amplifygen3 rollback --app pravah --env production
```

Rollback switches the web deployment and its captured configuration. It leaves PostgreSQL migrations in place. Prefer a forward migration for schema problems, and a fresh deploy after secret rotation. Keep an independent, approved backup plan for persistent data because Basic lacks point-in-time recovery.
