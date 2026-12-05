import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getDb } from '@pravah/db';
import { z } from 'zod';
import { currentUser, mockAuth, signIn, signOut } from '../../lib/auth';

export default async function Repos() {
  const user = await currentUser();
  if (!user) redirect('/');
  const db = await getDb();
  const repos = await db.repo.findMany({ where: { userId: user.id }, orderBy: { fullName: 'asc' },
    include: { scans: { orderBy: { createdAt: 'desc' }, take: 1 } } });
  const slug = z.string().regex(/^[a-z0-9-]+$/).safeParse(process.env.GITHUB_APP_SLUG);
  return <main className="shell">
    <nav className="flex justify-between"><Link href="/">Pravah</Link>
      <form action={async () => { 'use server'; await signOut({ redirectTo: '/' }); }}><button className="link">Sign out</button></form>
    </nav>
    <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
      <h1 className="heading">Repositories</h1>
      <div className="flex flex-wrap items-center gap-4">
        {slug.success && <a className="button" href={'https://github.com/apps/' + slug.data + '/installations/new'}>Connect repo</a>}
        {!mockAuth && <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/repos' }); }}>
          <button className="link">Refresh GitHub access</button>
        </form>}
      </div>
    </div>
    {!repos.length && <p className="mt-6 text-slate-600">Connect a repository to run your first scan.</p>}
    <ul className="mt-8 grid gap-4">
      {repos.map((repo) => <li className="panel flex flex-wrap items-center justify-between gap-4" key={repo.id}>
        <div><h2 className="font-semibold">{repo.fullName}</h2><p className="text-sm text-slate-600">{repo.defaultBranch}</p></div>
        <div className="flex items-center gap-4">
          {repo.scans[0] && <Link className="link" href={'/scans/' + repo.scans[0].id}>View latest scan</Link>}
          <form action="/api/actions" method="post"><input type="hidden" name="action" value="scan" />
            <input type="hidden" name="id" value={repo.id} /><button className="button">Run scan</button></form>
        </div>
      </li>)}
    </ul>
    <Link className="link mt-8 inline-block" href="/privacy">Privacy and account</Link>
  </main>;
}
