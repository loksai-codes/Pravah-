## What and why

<!-- What does this PR change, and why? Link the issue. -->

Closes #

## Type

- [ ] feat
- [ ] fix
- [ ] docs
- [ ] test
- [ ] refactor / chore / ci
- [ ] infra (CDK)

## Privacy impact

- [ ] **I have considered the privacy impact of this change.**
- [ ] This PR does not add new personal-data fields, sinks or third-party calls. *Or:* it does, and they are described below.
- [ ] No personal data or secrets are logged.
- [ ] No customer code is stored beyond short evidence snippets.
- [ ] Data locations match the deployment and threat model.

<!-- Describe any new personal-data flows here. -->

## Security

- [ ] No secrets committed (secrets come from SSM Parameter Store)
- [ ] Repo content sent to a model is delimited and scrubbed (if applicable)
- [ ] IAM changes are least privilege (if applicable); `cdk diff` attached
- [ ] No new AWS service, or an ADR is linked

## Checks

- [ ] Tests added or updated, and passing
- [ ] Typecheck and lint pass
- [ ] Docs updated
- [ ] No "compliant" or legal-advice wording
- [ ] **Evidence entry added** in `evidence/` (if an AI agent was used), with model and effort

## AI assistance

<!-- Tool, model and effort used, or "none". Link the evidence entry. -->
