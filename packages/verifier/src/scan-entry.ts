import { checkRepo } from '@pravah/checks';

const target = process.argv[2];
if (!target) {
  process.exitCode = 1;
} else {
  try {
    const report = await checkRepo(target, { env: {} });
    process.stdout.write(
      JSON.stringify({
        checks: report.checks.map(({ id, status }) => ({ id, status })),
        findings: report.findings.map(({ checkId, evidence }) => ({
          checkId,
          evidence,
        })),
        diagnosticCount: report.diagnostics.length,
        readiness: report.readiness,
      }),
    );
  } catch {
    process.exitCode = 1;
  }
}
