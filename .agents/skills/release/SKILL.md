---
name: release
description: Use when cutting a tagged release of Pravah (for example v1.0.0): updating CHANGELOG.md, tagging v*, and running the deploy checklist for the production CDK and Amplify deploy. Do not use for staging deploys (those run automatically on merge to main) or for infrastructure design changes (use aws-cdk-change).
---

# Release

Deploy stage policy: small model at **low** effort is enough for templated release work. Raise it only if something fails.

## Inputs

- Target version (SemVer), such as `v1.0.0`
- Merged PRs since the last tag

## Steps

1. Read `AGENTS.md` and `docs/ROADMAP.md` (Deploy stage, CI/CD pipeline).
2. Create a branch: `release/vX.Y.Z`.
3. Move the `Unreleased` items in `CHANGELOG.md` into a new `[X.Y.Z] - YYYY-MM-DD` section (Keep a Changelog). Use only items from merged PRs.
4. Bump the version in the workspace `package.json` files (TODO until they exist).
5. Open a PR and get human approval. A human merges it.
6. **Pre-deploy checklist:**
   - [ ] CI green on `main`: lint, typecheck, unit, Semgrep rule tests, guardrail
   - [ ] Staging deploy succeeded and Playwright smoke tests passed
   - [ ] `cdk diff` for production reviewed
   - [ ] Database migrations reviewed, with rollback steps written
   - [ ] GitHub App key rotated if this is the demo release
   - [ ] AWS Budget alerts active
   - [ ] Reports still show "Not legal advice"
7. Tag `vX.Y.Z` on `main` and push the tag. CI deploys to production and Amplify builds the web app.
8. Verify the live Amplify URL and run a scan of ChaiCart.
9. Create a GitHub Release with the changelog section.
10. Log evidence with `log-evidence` (stage: Deploy).

## Rollback

Redeploy the previous tag through CI. Roll back migrations using the steps written in step 6. Record what happened in the evidence entry.

## Outputs

- Updated `CHANGELOG.md`, tag, GitHub Release, live deploy

## Files touched

- `CHANGELOG.md`, `package.json` files
- `evidence/<date>-<slug>.md`, `evidence/stage-index.md`

## Done checklist

- [ ] Changelog updated; tag pushed
- [ ] Pre-deploy checklist complete
- [ ] Production verified
- [ ] Evidence entry written
