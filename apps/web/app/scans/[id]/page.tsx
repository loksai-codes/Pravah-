import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { currentUser } from '../../../lib/auth';
import { ownedScan } from '../../../lib/scans';
import { recordId } from '../../../lib/security';
import { FlowMap } from './map';
import { RefreshStatus } from './refresh';
import { displayStatus, hostedJobs } from '../../../lib/demo';

const graph = z.array(z.object({ id: z.string(), label: z.string(), kind: z.enum(['source', 'store', 'sink']) }));

export default async function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  const id = recordId.safeParse((await params).id);
  if (!id.success) notFound();
  const user = await currentUser();
  if (!user) redirect('/');
  const scan = await ownedScan(id.data, user.id);
  if (!scan) notFound();
  const active = (status?: string) => status === 'queued' || status === 'running';
  const status = displayStatus(scan);
  const nodes = graph.safeParse(scan.graphNodes);
  return <main className="shell">
    <Link className="link" href="/repos">Repositories</Link>
    <h1 className="heading mt-6">{scan.repo.fullName}</h1>
    <p className="mt-2 text-slate-600">Scan status <strong>{status}</strong></p>
    {(active(status) || scan.findings.some(({ fixes }) => fixes[0] && active(displayStatus(fixes[0])))) && <RefreshStatus />}
    {(status === 'failed' || status === 'interrupted') && <p className="mt-5">Run a fresh scan from the repository page.</p>}
    {status === 'verified' && <>
      <div className="panel my-6 flex flex-wrap items-center justify-between gap-4">
        <div><h2 className="font-semibold">Readiness score</h2>
          <p className="text-3xl font-semibold text-teal-800">{scan.score === null ? 'Unavailable' : Math.round(scan.score * 100) + '%'}</p>
        </div>
        <div className="flex gap-4">
          <a className="link" href={'/api/reports/' + scan.id + '?format=html'}>Download HTML</a>
          <a className="link" href={'/api/reports/' + scan.id + '?format=json'}>Download JSON</a>
        </div>
      </div>
      <section className="panel"><h2 className="mb-3 text-xl font-semibold">Data-flow map</h2>
        <FlowMap nodes={nodes.success ? nodes.data : []} edges={scan.edges} /></section>
      <section className="panel mt-6 overflow-x-auto"><h2 className="mb-3 text-xl font-semibold">Findings</h2>
        {scan.findings.length ? <table className="w-full text-left text-sm">
          <thead><tr><th>Finding</th><th>Severity</th><th>Evidence</th><th>Fix status</th></tr></thead>
          <tbody>{scan.findings.map((finding) => {
            const fix = finding.fixes[0];
            const fixStatus = fix && displayStatus(fix);
            const href = 'https://github.com/' + scan.repo.fullName + '/blob/' + scan.commitSha + '/' +
              finding.file.split('/').map(encodeURIComponent).join('/') + '#L' + finding.line;
            return <tr className="border-t border-slate-200" key={finding.id}>
              <td className="max-w-md py-4 pr-5"><strong>{finding.checkId}</strong><p>{finding.explanation}</p></td>
              <td className="pr-5">{finding.severity}</td>
              <td className="pr-5"><a className="link" href={href}>{finding.file}:{finding.line}</a></td>
              <td>{fix && <p>Fix {fixStatus} {fix.engine && <span>({fix.engine === 'ai' ? 'AI' : 'deterministic'}) </span>}{fix.prUrl && <a className="link" href={fix.prUrl}>View PR</a>}</p>}
                {(hostedJobs || scan.repo.canFix) && ['PV-01', 'PV-02', 'PV-03', 'PV-04'].includes(finding.checkId) &&
                  (!fix || fixStatus === 'failed' || fixStatus === 'interrupted') && <form action="/api/actions" method="post">
                    <input type="hidden" name="action" value="fix" /><input type="hidden" name="id" value={finding.id} />
                    <button className="button">{fixStatus === 'interrupted' ? 'Recover fix' : 'Fix'}</button>
                  </form>}</td>
            </tr>;
          })}</tbody></table> : <p>No open findings were observed.</p>}
      </section>
      <p className="mt-6 text-sm text-slate-600">Not legal advice.</p>
    </>}
  </main>;
}
