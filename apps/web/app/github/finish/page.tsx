import { signIn } from '../../../lib/auth';
import { Button, Card, Footer, GitHubMark, Header } from '../../ui';

export default function FinishInstallation() {
  return <><Header /><main className="shell dashboard centered-page" id="main">
    <Card className="empty-state"><h1 className="heading">Connect your GitHub repositories</h1>
      <p>Confirm your GitHub account to load repositories available through the Pravah installation.</p>
      <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/repos' }); }}>
        <Button><GitHubMark /> Continue with GitHub</Button>
      </form>
    </Card>
  </main><Footer /></>;
}
