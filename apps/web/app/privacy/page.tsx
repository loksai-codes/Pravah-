import { z } from 'zod';
import { currentUser } from '../../lib/auth';
import { Button, Card, Footer, GitHubMark, Header } from '../ui';

export default async function Privacy({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  // Keep the public notice readable when authentication or its database is unavailable.
  const user = await currentUser().catch(() => null);
  const contact = z.string().email().safeParse(process.env.PRAVAH_PRIVACY_EMAIL);
  const deleted = z.literal('1').safeParse((await searchParams).deleted).success;
  return <><Header /><main className="shell dashboard prose-page" id="main">
    <div className="page-header"><div><h1 className="heading">Pravah privacy</h1><p>How Pravah processes your data and what you can control.</p></div></div>
    <Card className="privacy-content">
      <h2>Data use and hosting</h2>
      <p>Pravah uses your GitHub identity to connect authorized repositories, process scans and fixes, and retain engineering evidence and account activity.</p>
      <p>The hosted demo stores account and connected-repository records, scan and finding evidence, fix outcomes, and audit history in AWS Amplify PostgreSQL in Sydney, Australia. GitHub-hosted Actions runners outside India create temporary copies of the public demo repository and process scans and fixes.</p>
      <p>The production fix engine runs without a model provider. Preview environments with AI fixes enabled send public demo code context to OpenAI for the requested fix.</p>
      <h2>Retention and your account</h2>
      <p>Account, repository, scan, fix and audit records remain while your account exists. There is currently no automatic expiry for these records. Deleting your account removes these records from Pravah’s application database. GitHub installations, workflow records and pull requests follow GitHub’s own retention and removal controls.</p>
      <p>For privacy questions or requests, {contact.success
        ? <a className="link" href={'mailto:' + contact.data}>email {contact.data}</a>
        : <a className="link icon-link" href="https://github.com/loksai-codes/Pravah-/blob/main/SECURITY.md#reporting-a-vulnerability"><GitHubMark /> use the published maintainer contact</a>}.</p>
      {deleted && !user && <p className="notice" role="status">Your Pravah account was deleted.</p>}
      {user && <div className="privacy-actions"><a className="button button-secondary" href="/api/account">Export my Pravah account</a>
        <form action="/api/actions" method="post">
          <input type="hidden" name="action" value="delete-account" />
          <label className="checkbox-label"><input type="checkbox" required /> I want to delete my Pravah account.</label>
          <Button variant="danger">Delete my Pravah account</Button>
        </form></div>}
    </Card>
  </main><Footer /></>;
}
