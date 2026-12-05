# Security policy

Pravah handles other companies' source code, so we take security reports seriously.

## Supported versions

Pravah is in development and has no supported releases yet. Reports against `main` are welcome.

## Reporting a vulnerability

**Do not open a public issue.**

- Preferred: use GitHub's [private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) on this repository (Security tab → "Report a vulnerability").
- Alternative: email [Loksaipalyam.in@gmail.com](mailto:Loksaipalyam.in@gmail.com).

Please include:

- A description of the issue and its impact
- Steps to reproduce, or a proof of concept
- Affected component (for example `packages/fixer`, `infra/`, `action/`)

Do not include real personal data or other people's source code in your report.

## What to expect

- Acknowledgement of your report
- An assessment and a fix plan
- Credit in the release notes if you want it

Response-time targets will be set before the first release.

## Areas of special interest

- GitHub App token handling and scope
- Prompt injection via scanned repo content
- Fix agents escaping the sandbox or pushing outside `pravah/fix-*` branches
- IAM privilege escalation in the CDK stacks
- Customer code or personal data persisting longer than documented

See [docs/THREATS.md](docs/THREATS.md) for the threat model.
