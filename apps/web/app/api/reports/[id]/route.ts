import { currentUser } from '../../../../lib/auth';
import { ownedScan } from '../../../../lib/scans';
import { allowRequest, pageFormat, recordId } from '../../../../lib/security';
import { describeCoverage, coverageStatus } from '../../../../lib/coverage';
import { storedGraph } from '../../../../lib/flow-traces';
import { maxStoredEdges } from '@pravah/api';

const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = recordId.safeParse((await params).id);
  const format = pageFormat.safeParse(new URL(request.url).searchParams.get('format'));
  if (!id.success || !format.success) return new Response(null, { status: 400 });
  const user = await currentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!allowRequest('reports:' + user.id, 30)) return new Response(null, { status: 429 });
  const scan = await ownedScan(id.data, user.id);
  if (!scan || scan.status !== 'verified') return new Response(null, { status: 404 });
  const coverage = describeCoverage(scan.coverage);
  const graph = storedGraph(scan.graphNodes, scan.edges, scan.graphTruncated, maxStoredEdges);
  const report = { repository: scan.repo.fullName, commit: scan.commitSha, score: scan.score,
    nodes: graph.nodes, edges: graph.edges, graphTruncated: graph.limited, coverage,
    fields: scan.fields, findings: scan.findings, disclaimer: 'Not legal advice.' };
  const headers = {
    'Cache-Control': 'no-store',
    'Content-Disposition': 'attachment; filename="pravah-report.' + format.data + '"',
    'X-Content-Type-Options': 'nosniff',
  };
  if (format.data === 'json') return Response.json(report, { headers });
  const findings = report.findings.map((item) => '<tr><td>' + escapeHtml(item.checkId) + '</td><td>' +
    escapeHtml(item.severity) + '</td><td>' + escapeHtml(item.file) + ':' + item.line + '</td><td>' +
    escapeHtml(item.explanation) + '</td></tr>').join('');
  const checks = coverage.checks?.map(({ id, status }) => '<li>' + escapeHtml(id) + ': ' +
    escapeHtml(coverageStatus[status]) + '</li>').join('') ??
    '<li>Per-check coverage is unknown for this older scan. Run a new scan for a coverage record.</li>';
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>Pravah scan report</title>' +
    '<h1>' + escapeHtml(report.repository) + '</h1><p>Commit ' + escapeHtml(report.commit ?? '') +
    '</p><p>Readiness score ' + (report.score === null ? 'Unavailable' : Math.round(report.score * 100) + '%') +
    '</p><h2>Checks and coverage limits</h2><p>' + escapeHtml(coverage.scope + ' ' + coverage.certificate) + '</p><ul>' +
    checks + coverage.limitations.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>' +
    (graph.limited ? '<p>The stored graph is bounded. This report does not include every edge.</p>' : '') +
    '<table><thead><tr><th>Check</th><th>Severity</th><th>Evidence</th><th>Explanation</th></tr></thead><tbody>' +
    findings + '</tbody></table><p>Not legal advice.</p></html>', {
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'" },
  });
}
