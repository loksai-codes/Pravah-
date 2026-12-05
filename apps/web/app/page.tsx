import Link from 'next/link';
import { mockAuth, signIn } from '../lib/auth';

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-24">
      <p className="font-semibold tracking-wide text-teal-700">Pravah</p>
      <h1 className="mt-5 max-w-2xl text-5xl font-semibold tracking-tight sm:text-6xl">See where personal data flows.</h1>
      <p className="mt-6 max-w-xl text-lg text-slate-600">Map data across your GitHub repository, review privacy findings, and open tested fix pull requests.</p>
      {mockAuth ? <Link className="button mt-8" href="/api/auth/signin?callbackUrl=/repos">Sign in</Link> :
        <form className="mt-8" action={async () => { 'use server'; await signIn('github', { redirectTo: '/repos' }); }}>
          <button className="button">Sign in with GitHub</button>
        </form>}
      <Link className="mt-8 block text-sm text-teal-800 underline" href="/privacy">Pravah privacy</Link>
    </main>
  );
}
