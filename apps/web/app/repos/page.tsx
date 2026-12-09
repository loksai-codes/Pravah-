import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Clock3, FolderGit2, GitBranch, Play, RefreshCw, UserRound } from 'lucide-react';
import { getDb } from '@pravah/db';
import { z } from 'zod';
import { currentUser, mockAuth, signIn, signOut } from '../../lib/auth';
import { displayStatus } from '../../lib/demo';
import { Button, Card, Footer, GitHubMark, Header, ScanTime, ScoreRing, StatusPill } from '../ui';
import { ScanCoverage } from '../scan-coverage';
import { noticeText } from '../../lib/notices';

export default async function Repos({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user) redirect('/');
  const db = await getDb();
  const repos = await db.repo.findMany({ where: { userId: user.id }, orderBy: { fullName: 'asc' },
    include: { scans: { orderBy: { createdAt: 'desc' }, take: 1 } } });
  const slug = z.string().regex(/^[a-z0-9-]+$/).safeParse(process.env.GITHUB_APP_SLUG);
  const connectUrl = slug.success ? 'https://github.com/apps/' + slug.data + '/installations/new' : null;
  const notice = noticeText((await searchParams).notice);

  return <>
    <Header><span className="avatar" aria-label="Signed-in account" role="img"><UserRound size={17} aria-hidden="true" /></span>
      <form action={async () => { 'use server'; await signOut({ redirectTo: '/' }); }}><Button variant="secondary">Sign out</Button></form>
    </Header>
    <main className="shell dashboard" id="main">
      <div className="page-header">
        <div><p className="eyebrow">Workspace</p><h1 className="heading">Repositories</h1><p>Run privacy scans and review readiness evidence for your connected code.</p></div>
        <div className="page-actions">
          {!mockAuth && <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/repos' }); }}>
            <Button variant="secondary"><RefreshCw size={16} aria-hidden="true" /> Refresh GitHub access</Button>
          </form>}
          {!!repos.length && connectUrl && <a className="button button-primary" href={connectUrl}><GitHubMark /> Connect repo</a>}
        </div>
      </div>
      {notice && <p className="notice mb-4" role="status">{notice}</p>}
      {repos.length ? <ul className="repo-grid">
        {repos.map((repo) => {
          const scan = repo.scans[0];
          return <li key={repo.id}><Card className="repo-card">
            <div className="repo-top"><span className="icon-tile"><FolderGit2 size={22} aria-hidden="true" /></span><StatusPill status={scan ? displayStatus(scan) : undefined} /></div>
            <h2>{repo.fullName}</h2>
            <p className="meta-line"><GitBranch size={15} aria-hidden="true" /><code>{repo.defaultBranch}</code></p>
            <div className="repo-readiness">
              <div><p className="meta-label">Last scan</p><p className="meta-line"><Clock3 size={15} aria-hidden="true" />{scan ? <ScanTime value={scan.finishedAt ?? scan.createdAt} /> : 'No scans yet'}</p></div>
              <div><p className="meta-label">Readiness</p><ScoreRing score={scan?.score ?? null} small /></div>
            </div>
            {scan?.score != null && <ScanCoverage value={scan.coverage} />}
            <div className="repo-actions">
              {scan && <Link className="link icon-link" href={'/scans/' + scan.id}>View latest scan <ArrowRight size={16} aria-hidden="true" /></Link>}
              <form action="/api/actions" method="post"><input type="hidden" name="action" value="scan" />
                <input type="hidden" name="id" value={repo.id} /><Button><Play size={15} aria-hidden="true" /> Run scan</Button></form>
            </div>
          </Card></li>;
        })}
      </ul> : <Card className="empty-state">
        <span className="icon-tile"><FolderGit2 size={24} aria-hidden="true" /></span>
        <h2>Connect your first repo</h2>
        <p>Once a repository is connected, you can run your first privacy scan here.</p>
        {connectUrl && <a className="button button-primary" href={connectUrl}><GitHubMark /> Connect repo</a>}
      </Card>}
    </main>
    <Footer />
  </>;
}
