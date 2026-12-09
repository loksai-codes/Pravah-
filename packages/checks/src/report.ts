import type { Evidence } from '@pravah/scanner';
import type { ReadinessReport } from './index.js';
import { coverageScope } from './coverage.js';

export type ReportFormat = 'json' | 'md' | 'html';
const states = {
  open: 'Open',
  closed: 'No finding observed',
  not_applicable: 'Applicability not established',
};

function readiness(report: ReadinessReport) {
  const { score, closed, applicable } = report.readiness;
  return score === null
    ? 'No applicable checks'
    : `${(score * 100).toFixed(1)}% · ${closed} of ${applicable} applicable checks closed`;
}

function htmlText(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  );
}

function markdownText(value: string) {
  return htmlText(value.replace(/[\r\n]+/g, ' ')).replace(
    /[\\`*_[\]{}|]/g,
    '\\$&',
  );
}

const location = (item: Evidence) => item.file + ':' + item.line;

function markdown(report: ReadinessReport) {
  const lines = [
    '# Pravah readiness report — ' + markdownText(report.repository),
    '',
    '> ' + report.disclaimer,
    '',
    '**Readiness:** ' + readiness(report),
    '',
    'Readiness is the share of applicable checks with no open finding in this scan.',
    coverageScope.scope,
    ...coverageScope.limitations,
    coverageScope.certificate,
    '',
    'Scanner ' +
      markdownText(report.scannerVersion) +
      (report.commitSha ? ' · Commit ' + report.commitSha : ''),
    '',
    '## Checks evaluated',
    '',
    '| Check | What was checked | Status |',
    '| --- | --- | --- |',
    ...report.checks.map(
      (check) =>
        `| ${check.id} ${markdownText(check.title)} | ${markdownText(check.description)} | ${states[check.status]} |`,
    ),
    '',
    '## Findings',
    '',
  ];
  if (!report.findings.length) lines.push('No open findings in this scan.', '');
  for (const finding of report.findings) {
    lines.push(
      '### ' + finding.checkId + ' · ' + finding.severity,
      '',
      markdownText(finding.explanation),
      '',
      ...finding.evidence.map(
        (item) => '- ' + markdownText(location(item) + ' — ' + item.snippet),
      ),
      '',
    );
  }
  lines.push('## Human review', '');
  if (!report.humanReview.length)
    lines.push('No review items identified by this scan.', '');
  for (const review of report.humanReview) {
    lines.push(
      '- ' +
        (review.checkId ? review.checkId + ' · ' : '') +
        markdownText(review.task),
    );
    for (const item of review.evidence)
      lines.push('  - ' + markdownText(location(item)));
  }
  return lines.join('\n') + '\n';
}

function html(report: ReadinessReport) {
  const e = htmlText;
  const evidence = (items: Evidence[]) =>
    items.length
      ? '<ul>' +
        items
          .map(
            (item) =>
              '<li><code>' +
              e(location(item)) +
              '</code> — ' +
              e(item.snippet) +
              '</li>',
          )
          .join('') +
        '</ul>'
      : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pravah readiness report — ${e(report.repository)}</title>
<style>
:root { color: #192940; background: #fff; font: 16px/1.55 system-ui, sans-serif; }
main { max-width: 58rem; margin: 3rem auto; padding: 0 1.25rem; }
h1, h2, h3 { line-height: 1.2; }
h2 { margin-top: 2rem; }
.summary { border-left: .3rem solid #276456; padding: .3rem 0 .3rem 1rem; margin: 1.5rem 0; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: .65rem; border-bottom: 1px solid #c8d3e0; text-align: left; vertical-align: top; }
thead { background: #edf3f7; }
code { overflow-wrap: anywhere; }
@media print { main { margin: 0; padding: 0; } h2, h3 { break-after: avoid; } tr { break-inside: avoid; } }
</style>
</head>
<body><main>
<h1>Pravah readiness report — ${e(report.repository)}</h1>
<p>${e(report.disclaimer)}</p>
<div class="summary"><strong>${e(readiness(report))}</strong><br>
Readiness is the share of applicable checks with no open finding in this scan.<br>
${e(coverageScope.scope)} ${e(coverageScope.certificate)}
<ul>${coverageScope.limitations.map((item) => '<li>' + e(item) + '</li>').join('')}</ul></div>
<p>Scanner ${e(report.scannerVersion)}${report.commitSha ? ' · Commit <code>' + e(report.commitSha) + '</code>' : ''}</p>
<h2>Checks evaluated</h2>
<table><thead><tr><th scope="col">Check</th><th scope="col">What was checked</th><th scope="col">Status</th></tr></thead><tbody>
${report.checks.map((check) => `<tr><th scope="row">${check.id} ${e(check.title)}</th><td>${e(check.description)}</td><td>${states[check.status]}</td></tr>`).join('\n')}
</tbody></table>
<h2>Findings</h2>
${
  report.findings.length
    ? report.findings
        .map(
          (finding) => `<section>
<h3>${finding.checkId} · ${finding.severity}</h3><p>${e(finding.explanation)}</p>${evidence(finding.evidence)}
</section>`,
        )
        .join('\n')
    : '<p>No open findings in this scan.</p>'
}
<h2>Human review</h2>
${
  report.humanReview.length
    ? '<ul>' +
      report.humanReview
        .map(
          (review) =>
            '<li>' +
            (review.checkId ? review.checkId + ' · ' : '') +
            e(review.task) +
            evidence(review.evidence) +
            '</li>',
        )
        .join('') +
      '</ul>'
    : '<p>No review items identified by this scan.</p>'
}
</main></body></html>
`;
}

export function renderReport(report: ReadinessReport, format: ReportFormat) {
  switch (format) {
    case 'json':
      return JSON.stringify({ ...report, coverage: coverageScope }, null, 2) + '\n';
    case 'md':
      return markdown(report);
    case 'html':
      return html(report);
  }
}
