import { coverageStatus, describeCoverage } from '../lib/coverage';

export function ScanCoverage({ value }: { value: unknown }) {
  const coverage = describeCoverage(value);
  return <div className="text-sm">
    <p><strong>{coverage.certificate}</strong> {coverage.scope}</p>
    {!coverage.checks && <p>Per-check coverage is unknown for this older scan. Run a new scan for a coverage record.</p>}
    <details className="flow-details">
      <summary>Checks and coverage limits</summary>
      {coverage.scannerVersion && <p>Scanner {coverage.scannerVersion} · Diagnostics {coverage.diagnostics}</p>}
      {coverage.checks && <ul>{coverage.checks.map(({ id, status }) => <li key={id}><code>{id}</code> {coverageStatus[status]}</li>)}</ul>}
      <ul>{coverage.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
    </details>
  </div>;
}
