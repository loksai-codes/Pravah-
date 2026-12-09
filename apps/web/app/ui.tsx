import Link from 'next/link';
import { CircleCheck, CircleDot, CircleX, Clock, Loader, TriangleAlert } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { ThemeToggle } from './theme';

export const repositoryUrl = 'https://github.com/loksai-codes/Pravah-';
export const checkTitles: Record<string, string> = {
  'PV-01': 'PII in plaintext logs',
  'PV-02': 'No erasure path',
  'PV-03': 'No data-access export',
  'PV-04': 'Collection without consent record',
  'PV-05': 'Third-party processors receive PII',
  'PV-06': 'Child data without parental consent',
  'PV-07': 'No log retention setting',
  'PV-08': 'No breach runbook',
};

export function GitHubMark() {
  return <svg className="github-mark" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
  </svg>;
}

export function Wordmark() {
  return <Link href="/" className="wordmark">
    <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <path d="M7 12h6c2 0 2 4 4 4h8M7 20h6c2 0 2-4 4-4m4-4 4 4-4 4" stroke="var(--mark-stroke)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    Pravah
  </Link>;
}

export function Header({ children }: { children?: ReactNode }) {
  return <header className="site-header"><div className="shell header-inner">
    <Wordmark />
    <div className="header-actions">{children}<ThemeToggle /></div>
  </div></header>;
}

export function Footer() {
  return <footer className="site-footer"><div className="shell footer-inner">
    <div><Wordmark /><p>Hosted app and database in Sydney, Australia. Demo jobs run on GitHub-hosted runners outside India.</p></div>
    <nav aria-label="Footer">
      <a className="link icon-link" href={repositoryUrl}><GitHubMark /> GitHub</a>
      <Link className="link" href="/privacy">Pravah privacy</Link>
    </nav>
  </div></footer>;
}

type Variant = 'primary' | 'secondary' | 'danger';
export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={`button button-${variant} ${className}`} {...props} />;
}

export function ButtonLink({ href, variant = 'primary', children }: { href: string; variant?: Variant; children: ReactNode }) {
  return <Link href={href} className={`button button-${variant}`}>{children}</Link>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`panel ${className}`}>{children}</div>;
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={`badge tone-${tone}`}>{children}</span>;
}

const statuses = {
  queued: [Clock, 'Queued', 'medium'],
  running: [Loader, 'Running', 'info'],
  verified: [CircleCheck, 'Verified', 'success'],
  failed: [CircleX, 'Failed', 'high'],
  interrupted: [TriangleAlert, 'Interrupted', 'medium'],
  review: [TriangleAlert, 'Needs human review', 'medium'],
} as const;

export function StatusPill({ status, prefix }: { status?: string; prefix?: string }) {
  const [Icon, label, tone] = statuses[status as keyof typeof statuses] ?? [CircleDot, 'Not scanned', 'neutral'];
  return <Badge tone={tone}><Icon size={14} aria-hidden="true" />{prefix ? prefix + ' ' + label.toLowerCase() : label}</Badge>;
}

export const severities = ['critical', 'high', 'medium', 'low', 'info'] as const;

export function SeverityBadge({ severity, count }: { severity: string; count?: number }) {
  const tone = severities.find((value) => value === severity.toLowerCase()) ?? 'info';
  const label = tone === 'info' ? 'Info' : tone[0].toUpperCase() + tone.slice(1);
  return <Badge tone={tone}><span className="severity-dot" aria-hidden="true" />{label}{count !== undefined && <strong>{count}</strong>}</Badge>;
}

export function ScoreRing({ score, small = false }: { score: number | null; small?: boolean }) {
  const percent = score === null ? null : Math.round(score * 100);
  return <div className={`score-ring ${small ? 'score-small' : ''}`} role="img" aria-label={percent === null ? 'Readiness unavailable' : `Readiness ${percent}%`}>
    <svg aria-hidden="true" viewBox="0 0 100 100">
      <circle className="score-track" cx="50" cy="50" r="43" />
      {percent !== null && <circle className="score-fill" cx="50" cy="50" r="43" pathLength="100" strokeDasharray={`${percent} 100`} transform="rotate(-90 50 50)" />}
    </svg>
    <span>{percent === null ? '—' : `${percent}%`}</span>
  </div>;
}

export function ScanTime({ value }: { value: Date }) {
  return <time dateTime={value.toISOString()}>{new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(value)} UTC</time>;
}
