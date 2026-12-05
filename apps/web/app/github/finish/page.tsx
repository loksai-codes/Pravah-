import { signIn } from '../../../lib/auth';

export default function FinishInstallation() {
  return <main className="shell"><h1 className="heading">Connect your GitHub repositories</h1>
    <p className="my-5 text-slate-600">Confirm your GitHub account to load repositories available through the Pravah installation.</p>
    <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/repos' }); }}>
      <button className="button">Continue with GitHub</button>
    </form>
  </main>;
}
