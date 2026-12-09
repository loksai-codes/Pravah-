import { scanCoverage } from '@pravah/api';
import { coverageScope } from '@pravah/checks/coverage';

export function describeCoverage(raw: unknown) {
  const parsed = scanCoverage.safeParse(raw);
  return {
    ...coverageScope,
    checks: parsed.success ? parsed.data.checks : null,
    scannerVersion: parsed.success ? parsed.data.scannerVersion : null,
    diagnostics: parsed.success ? parsed.data.diagnostics : null,
  };
}

export const coverageStatus = {
  open: 'Finding observed',
  closed: 'No finding observed',
  not_applicable: 'Applicability not established',
};
