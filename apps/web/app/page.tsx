import Link from 'next/link';
import { ArrowDown, ArrowRight, Braces, Database, FileSearch, GitPullRequest, Network, ShieldCheck, ShieldEllipsis, Unplug } from 'lucide-react';
import { mockAuth, signIn } from '../lib/auth';
import { Badge, Button, checkTitles, Footer, GitHubMark, Header } from './ui';

const steps = [
  [Unplug, 'Connect', 'Choose a repository through the Pravah GitHub App.'],
  [FileSearch, 'Scan', 'Read supported TypeScript code for personal data.'],
  [Network, 'Map', 'Follow data from collection to storage and onward.'],
  [ShieldCheck, 'Check', 'Review findings tied to file and line evidence.'],
  [GitPullRequest, 'Fix', 'Open a tested patch for a supported finding.'],
  [ShieldEllipsis, 'Guard', 'Catch privacy regressions in pull requests.'],
] as const;

function HeroFlow() {
  return <figure className="hero-flow" aria-label="Illustration: checkout data flows to the customer database and logger. The exposed logging path is fixed with redaction.">
    <div className="flow-frame"><span><Network size={16} aria-hidden="true" /> Data flow</span><span className="flow-live">Illustration</span></div>
    <div className="flow-illustration" aria-hidden="true">
      <svg className="flow-wires" viewBox="0 0 510 218" preserveAspectRatio="none">
        <path d="M143 109H185C211 109 211 57 238 57H352" className="flow-wire" />
        <path d="M143 109H185C211 109 211 161 238 161H352" className="flow-wire leak-wire" />
        <path d="M143 109H185C211 109 211 57 238 57H352" className="flow-pulse" pathLength="100" />
      </svg>
      <div className="illustration-node node-entry"><Braces size={17} /> <span><small>Source</small> Checkout</span></div>
      <div className="illustration-node node-store"><Database size={17} /> <span><small>Store</small> Customer DB</span></div>
      <div className="illustration-node node-sink"><FileSearch size={17} /> <span><small>Sink</small> Logger</span></div>
      <span className="flow-tag stored">customer data</span>
      <span className="flow-tag leak"><span className="leak-before">PII exposed</span><span className="leak-after">PII redacted</span></span>
    </div>
    <div className="flow-caption"><ShieldCheck size={16} aria-hidden="true" /> PV-01 <span>·</span> Plaintext personal data in logs</div>
  </figure>;
}

export default function Home() {
  return <>
    <Header><nav aria-label="Main navigation" className="header-nav"><a href="#workflow">How it works</a><a href="#checks">Checks</a></nav></Header>
    <main id="main">
      <section className="shell hero">
        <div>
          <div className="eyebrow"><ShieldCheck size={16} aria-hidden="true" /> Privacy engineering for developers</div>
          <h1>See where your users’ data flows — and fix it before it leaks.</h1>
          <p className="hero-subhead">Build DPDP readiness evidence from the code you ship.</p>
          <div className="hero-actions">
            {mockAuth ? <Link className="button button-primary" href="/api/auth/signin?callbackUrl=/repos"><GitHubMark /> Sign in with GitHub</Link> :
              <form action={async () => { 'use server'; await signIn('github', { redirectTo: '/repos' }); }}>
                <Button><GitHubMark /> Sign in with GitHub</Button>
              </form>}
            <a className="button button-secondary" href="#workflow">See how it works <ArrowDown size={16} aria-hidden="true" /></a>
          </div>
        </div>
        <HeroFlow />
      </section>
      <section id="workflow" className="landing-band">
        <div className="shell landing-section">
          <div className="section-heading"><h2>How it works</h2><p>Trace privacy findings from the code that caused them to the patch that fixes them.</p></div>
          <ol className="workflow-grid">
            {steps.map(([Icon, title, description]) => <li key={title} className="workflow-step">
              <span className="icon-tile"><Icon size={21} aria-hidden="true" /></span>
              <div><h3>{title}</h3><p>{description}</p>{title === 'Guard' && <Badge>Coming soon</Badge>}</div>
            </li>)}
          </ol>
        </div>
      </section>
      <section id="checks" className="shell landing-section">
        <div className="section-heading"><h2>Eight privacy checks</h2><p>Supported findings can get deterministic fixes. Others are flagged for engineering review.</p></div>
        <ul className="checks-grid">
          {Object.entries(checkTitles).map(([id, title], index) => <li key={id} className="panel check-card">
            <div><code>{id}</code><Badge tone={index < 4 ? 'success' : 'neutral'}>{index < 4 ? 'Auto-fix supported' : 'Flagged'}</Badge></div>
            <h3>{title}</h3>
          </li>)}
        </ul>
      </section>
      <section className="shell trust-section">
        <div className="trust-panel">
          <div><ShieldCheck size={32} aria-hidden="true" /><h2>Review stays in your hands.</h2><p>Engineering evidence, not legal advice.</p></div>
          <ul>
            <li><ArrowRight size={17} aria-hidden="true" /> Scans read repository code. They never write changes.</li>
            <li><ArrowRight size={17} aria-hidden="true" /> Hosted deterministic fixes are verified by tests and a re-scan in network-disabled containers.</li>
            <li><ArrowRight size={17} aria-hidden="true" /> A human reviews and merges every fix.</li>
          </ul>
        </div>
      </section>
    </main>
    <Footer />
  </>;
}
