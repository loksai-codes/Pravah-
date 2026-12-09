import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Download, GitCommitHorizontal, GitPullRequest } from 'lucide-react';
import { z } from 'zod';
import { maxStoredEdges } from '@pravah/api';
import { currentUser } from '../../../lib/auth';
import { ownedScan } from '../../../lib/scans';
import { recordId } from '../../../lib/security';
import { FlowTraces } from './map';
import { RefreshStatus } from './refresh';
import { displayStatus, hostedJobs } from '../../../lib/demo';
import { Button, Card, checkTitles, Footer, GitHubMark, Header, ScanTime, ScoreRing, severities, SeverityBadge, StatusPill } from '../../ui';
import { ScanCoverage } from '../../scan-coverage';
import { noticeText } from '../../../lib/notices';
import { storedGraph } from '../../../lib/flow-traces';

const evidenceLocations = z.array(z.object({ file: z.string(), line: z.number().int() }));
const messages: Record<string, string> = {
  queued: 'Waiting for a worker to start the scan.',
  running: 'The worker is scanning your repository. Results will appear here.',
  failed: 'The scan could not finish. Run a fresh scan from the repository page.',
  interrupted: 'The scan was interrupted. Run a fresh scan from the repository page.',
};
const fixMessages: Record<string, string> = {
  queued: 'Waiting for a worker.',
  running: 'Preparing and verifying the patch.',
  failed: 'The fix did not complete. You can try again.',
  interrupted: 'The attempt was interrupted. Recover it to continue.',
};

export default async function ScanPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }>;
}) {
  const id = recordId.safeParse((await params).id);
  if (!id.success) notFound();
  const user = await currentUser();
  if (!user) redirect('/');
  const scan = await ownedScan(id.data, user.id);
  if (!scan) notFound();
  const active = (status?: string) => status === 'queued' || status === 'running';
  const status = displayStatus(scan);
  const diagram = storedGraph(scan.graphNodes, scan.edges, scan.graphTruncated, maxStoredEdges);
  const notice = noticeText((await searchParams).notice);
  return <>
    <Header />
    <main className="shell dashboard scan-dashboard" id="main">
      <Link className="link icon-link back-link" href="/repos"><ArrowLeft size={16} aria-hidden="true" /> Repositories</Link>
      <div className="page-header scan-heading">
        <div><p className="eyebrow">Privacy scan</p><h1 className="heading">{scan.repo.fullName}</h1></div>
        <StatusPill status={status} prefix="Scan" />
      </div>
      {(active(status) || scan.findings.some(({ fixes }) => fixes[0] && active(displayStatus(fixes[0])))) && <RefreshStatus />}
      {notice && <p className="notice mb-4" role="status">{notice}</p>}
      {messages[status] && <Card><p role="status">{messages[status]}</p></Card>}
      {status === 'verified' && <>
        <Card className="scan-summary">
          <div className="summary-score"><ScoreRing score={scan.score} /><div><h2>Readiness score</h2><p>Share of applicable checks closed</p></div></div>
          <div className="summary-details">
            <div className="severity-summary" role="group" aria-label="Findings by severity">{severities.map((severity) =>
              <SeverityBadge key={severity} severity={severity} count={scan.findings.filter((finding) => finding.severity.toLowerCase() === severity).length} />
            )}</div>
            <p className="meta-line"><ScanTime value={scan.finishedAt ?? scan.createdAt} />
              {scan.commitSha && <span className="meta-line"><GitCommitHorizontal size={16} aria-hidden="true" /><code title={scan.commitSha}>{scan.commitSha.slice(0, 12)}</code></span>}
            </p>
          </div>
          <div className="page-actions">
            <a className="button button-secondary" href={'/api/reports/' + scan.id + '?format=html'}><Download size={16} aria-hidden="true" /> Download HTML</a>
            <a className="button button-secondary" href={'/api/reports/' + scan.id + '?format=json'}><Download size={16} aria-hidden="true" /> Download JSON</a>
          </div>
        </Card>
        <Card className="mt-4"><ScanCoverage value={scan.coverage} /></Card>
        <section className="panel scan-section"><h2>Data-flow map</h2>
          <FlowTraces {...diagram} findings={scan.findings.map(({ id, checkId, file, line, evidence }) => {
            const parsed = evidenceLocations.safeParse(evidence);
            return { id, label: checkId + ' · ' + (checkTitles[checkId] ?? checkId),
              evidence: [{ file, line }, ...(parsed.success ? parsed.data : [])] };
          })} />
        </section>
        <section className="panel scan-section"><h2>Findings</h2>
          {scan.findings.length ? <ul className="finding-list">{scan.findings.map((finding) => {
            const fix = finding.fixes[0];
            const fixStatus = fix && (displayStatus(fix) === 'verified' && fix.reviewReason ? 'review' : displayStatus(fix));
            const href = 'https://github.com/' + scan.repo.fullName + '/blob/' + scan.commitSha + '/' +
              finding.file.split('/').map(encodeURIComponent).join('/') + '#L' + finding.line;
            return <li className="finding" key={finding.id}>
              <div>
                <div className="finding-labels"><code>{finding.checkId}</code><SeverityBadge severity={finding.severity} /></div>
                <h3>{checkTitles[finding.checkId] ?? finding.checkId}</h3>
                <p>{finding.explanation}</p>
                <a className="link icon-link evidence-link" href={href}><GitHubMark /> <code>{finding.file}:{finding.line}</code></a>
              </div>
              <div className="fix-actions">
                {fix && <div className="fix-status" role="status">
                  <StatusPill status={fixStatus} prefix="Fix" />
                  {fix.engine && <span className="meta-label">({fix.engine === 'ai' ? 'AI' : 'deterministic'})</span>}
                  {fixStatus === 'review' ? <p>Pravah opened this pull request as a draft labelled “needs human review”. Independent behaviour tests did not confirm that it affects only the signed-in user: {fix.reviewReason} Review the change and test it against real data before merging.</p> :
                    fixStatus === 'failed' && noticeText(fix.failureCode) ? <p>{noticeText(fix.failureCode)}</p> :
                    fixStatus && fixMessages[fixStatus] && <p>{fixMessages[fixStatus]}</p>}
                </div>}
                {fix?.prUrl && <a className="link icon-link" href={fix.prUrl}><GitHubMark /> View PR</a>}
                {(hostedJobs || scan.repo.canFix) && ['PV-01', 'PV-02', 'PV-03', 'PV-04'].includes(finding.checkId) &&
                  (!fix || fixStatus === 'failed' && !noticeText(fix.failureCode) || fixStatus === 'interrupted') && <form action="/api/actions" method="post">
                    <input type="hidden" name="action" value="fix" /><input type="hidden" name="id" value={finding.id} />
                    <Button><GitPullRequest size={16} aria-hidden="true" />{fixStatus === 'interrupted' ? 'Recover fix' : 'Fix'}</Button>
                  </form>}
              </div>
            </li>;
          })}</ul> : <p className="empty-findings">No open findings were observed.</p>}
        </section>
        <p className="disclaimer">Engineering evidence, not legal advice.</p>
      </>}
    </main>
    <Footer />
  </>;
}
