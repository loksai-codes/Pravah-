import Link from 'next/link';
import { z } from 'zod';
import { currentUser } from '../../lib/auth';

export default async function Privacy({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const user = await currentUser();
  const contact = z.string().email().safeParse(process.env.PRAVAH_PRIVACY_EMAIL);
  const deleted = z.literal('1').safeParse((await searchParams).deleted).success;
  return <main className="shell">
    <Link className="link" href="/">Pravah</Link><h1 className="heading mt-6">Pravah privacy</h1>
    <div className="panel mt-6 grid gap-4">
      <p>Pravah uses your GitHub identity to connect authorized repositories, process scans and fixes, and retain engineering evidence and account activity.</p>
      <p>Repository copies are temporary. Stored results contain repository metadata and evidence locations.</p>
      {contact.success && <p>For privacy questions, contact <a className="link" href={'mailto:' + contact.data}>{contact.data}</a>.</p>}
      {deleted && !user && <p role="status">Your Pravah account was deleted.</p>}
      {user && <><a className="link" href="/api/account">Export my Pravah account</a>
        <p>Deleting your account removes its repositories, scan results, fixes and audit history from Pravah. GitHub installations and pull requests are managed on GitHub.</p>
        <form action="/api/actions" method="post">
          <input type="hidden" name="action" value="delete-account" />
          <label className="mb-3 block"><input type="checkbox" required /> I want to delete my Pravah account.</label>
          <button className="button">Delete my Pravah account</button>
        </form></>}
    </div>
  </main>;
}
