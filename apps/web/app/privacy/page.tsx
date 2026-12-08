import Link from 'next/link';
import { z } from 'zod';
import { currentUser } from '../../lib/auth';

export default async function Privacy({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  // Keep the public notice readable when authentication or its database is unavailable.
  const user = await currentUser().catch(() => null);
  const contact = z.string().email().safeParse(process.env.PRAVAH_PRIVACY_EMAIL);
  const deleted = z.literal('1').safeParse((await searchParams).deleted).success;
  return <main className="shell">
    <Link className="link" href="/">Pravah</Link><h1 className="heading mt-6">Pravah privacy</h1>
    <div className="panel mt-6 grid gap-4">
      <p>Pravah uses your GitHub identity to connect authorized repositories, process scans and fixes, and retain engineering evidence and account activity.</p>
      <p>The hosted demo stores account and connected-repository records, scan and finding evidence, fix outcomes, and audit history in AWS Amplify PostgreSQL in Sydney, Australia. GitHub-hosted Actions runners outside India create temporary copies of the public demo repository and process scans and fixes.</p>
      <p>The production fix engine runs without a model provider. Preview environments with AI fixes enabled send public demo code context to OpenAI for the requested fix.</p>
      <p>Account, repository, scan, fix and audit records remain while your account exists. There is currently no automatic expiry for these records. Deleting your account removes these records from Pravah’s application database. GitHub installations, workflow records and pull requests follow GitHub’s own retention and removal controls.</p>
      <p>For privacy questions or requests, {contact.success
        ? <a className="link" href={'mailto:' + contact.data}>email {contact.data}</a>
        : <a className="link" href="https://github.com/loksai-codes/Pravah-/blob/main/SECURITY.md#reporting-a-vulnerability">use the published maintainer contact</a>}.</p>
      {deleted && !user && <p role="status">Your Pravah account was deleted.</p>}
      {user && <><a className="link" href="/api/account">Export my Pravah account</a>
        <form action="/api/actions" method="post">
          <input type="hidden" name="action" value="delete-account" />
          <label className="mb-3 block"><input type="checkbox" required /> I want to delete my Pravah account.</label>
          <button className="button">Delete my Pravah account</button>
        </form></>}
    </div>
  </main>;
}
