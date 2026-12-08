# GitHub App setup

For the hosted public ChaiCart demo, follow [DEPLOY.md](DEPLOY.md) for Amplify secret names, the worker workflow and the actual callback, setup and webhook URLs. The steps below describe local development.

Pravah uses one GitHub App for Auth.js sign-in and repository access. Use the GitHub App's client ID and secret for OAuth. [GitHub App registration](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)

## Register the app

1. In GitHub developer settings, create a GitHub App named Pravah (or an available development name). Set its homepage to your dashboard origin.
2. Set the callback URL to `<AUTH_URL>/api/auth/callback/github`. Leave **Request user authorization (OAuth) during installation** off and set the setup URL to `<AUTH_URL>/github/setup`. Pravah starts its own OAuth request after installation so Auth.js can generate the callback state.
3. Set the active webhook URL to the HTTPS endpoint `<AUTH_URL>/api/github/webhook`. Enter the same secret in GitHub and the server environment. A local dashboard needs an approved HTTPS forwarding endpoint for GitHub to deliver webhook requests.
4. Grant repository **Contents — Read and write**, **Pull requests — Read and write**, and **Checks — Read and write**. Keep Metadata read and leave other permissions unset. GitHub delivers installation and installation repository events to GitHub Apps.
5. Generate a private key and client secret. Store them in your secret manager and inject them into the relevant process environment. Restrict installations to the intended owners and select only the repositories you want to scan.
6. In each repository, use a ruleset to block GitHub App pushes to the default branch and require human PR review. [ADR 0003](adr/0003-github-app-permissions.md)

## Environment

| Variable | Consumer | Value |
| --- | --- | --- |
| `DATABASE_URL` | Prisma, worker, web | PostgreSQL connection string using the local host port or provisioned database |
| `PRAVAH_POSTGRES_PASSWORD` | Docker Compose | Password for the local `pravah` role |
| `PRAVAH_POSTGRES_PORT` | Docker Compose | Optional loopback host port, default 5432 |
| `AUTH_URL` | Web | Canonical dashboard origin, such as `http://localhost:3000` |
| `AUTH_SECRET` | Web | Random Auth.js session secret |
| `GITHUB_CLIENT_ID` | Web | GitHub App client ID |
| `GITHUB_CLIENT_SECRET` | Web | GitHub App client secret |
| `GITHUB_APP_ID` | Web, worker | Numeric GitHub App ID |
| `GITHUB_APP_PRIVATE_KEY` | Local web, standalone worker | GitHub App PEM, with literal newlines or escaped newline sequences |
| `GITHUB_APP_SLUG` | Web | App slug from its GitHub URL |
| `GITHUB_WEBHOOK_SECRET` | Web/API | Shared webhook HMAC secret |
| `PRAVAH_PRIVACY_EMAIL` | Web | Maintainer's privacy contact address |
| `PRAVAH_FIX_ENGINE` | Worker | Defaults to `deterministic`. Set to `ai` only to opt in to OpenAI fixes |
| `PRAVAH_FIX_PROVIDER` | Worker | Set to `openai` only when opting in to AI fixes |
| `PRAVAH_FIX_MODEL` | Worker | Codex model identifier for optional AI fixes |
| `PRAVAH_FIX_MODEL_PV01`, `PRAVAH_FIX_MODEL_PV02`, `PRAVAH_FIX_MODEL_PV03`, `PRAVAH_FIX_MODEL_PV04` | Worker | Optional per-check Codex model overrides |
| `PRAVAH_FIX_TIMEOUT_MS`, `PRAVAH_FIX_TOKEN_BUDGET` | Worker | Optional fixer limits |
| `CODEX_API_KEY` or `OPENAI_API_KEY` | Worker | Optional Codex credential for AI fixes |
| `PRAVAH_E2E_PASSWORD` | Playwright/dev web | Automatically generated mock sign-in password for a dedicated seeded test DB |

The hosted web server fetches its GitHub App signing key from Parameter Store. The other hosted web runtime secrets live in Amplify. The GitHub-hosted demo worker receives scoped installation grants from the web server and its shared credential from the GitHub demo environment. Local tests run without GitHub or Codex credentials. See the [fixer README](../packages/fixer/README.md) for the offline runtime and dependency cache requirements.

## Run locally

```sh
pnpm install --frozen-lockfile
docker compose up -d --wait
pnpm --filter @pravah/db migrate
pnpm build
pnpm --filter @pravah/worker start
```

In another shell with the web environment, run `pnpm --filter @pravah/web dev`. Sign in, choose **Connect repo**, install on a selected repo, and complete the setup prompt. The OAuth callback uses the intersection of the user's GitHub access and the App installation to synchronize the repository list. Fix publication additionally requires GitHub push access. For scans, the worker requests read-only repository-scoped installation tokens. For publication, it requests a separate write token scoped to the same repository. [User-access repository endpoint](https://docs.github.com/en/rest/apps/installations#list-repositories-accessible-to-the-user-access-token) · [Installation access tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)

Choose **Run scan**, then open **Fix** on an eligible finding from the current branch head. The worker requires the typecheck, tests and re-scan to pass before pushing to a `pravah/fix-*` branch and publishing a check and PR. If the branch has changed since the scan, run a new scan.

## Seeded browser tests

Use a separate development database. Apply the migration, then run:

```sh
pnpm --filter @pravah/db seed
pnpm --filter @pravah/web exec playwright install chromium
pnpm --filter @pravah/web exec playwright test
```

Leave the worker stopped while running the seeded browser tests. They simulate fix completion without calling GitHub. The seeded IDs and repository are fictional.
