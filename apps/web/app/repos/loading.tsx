import { Header } from '../ui';

export default function LoadingRepositories() {
  return <><Header /><main className="shell dashboard" id="main" aria-busy="true">
    <h1 className="heading">Repositories</h1>
    <p role="status" className="sr-only">Loading repositories</p>
    <div className="repo-grid" aria-hidden="true">
      {[1, 2].map((item) => <div key={item} className="panel repo-card"><div className="skeleton h-10 w-10" />
        <div className="skeleton mt-5 h-6 w-2/3" /><div className="skeleton mt-3 h-4 w-1/3" /><div className="skeleton mt-9 h-12 w-full" /></div>)}
    </div>
  </main></>;
}
