'use client';

import { TriangleAlert } from 'lucide-react';
import { Button, ButtonLink, Card, Footer, Header } from './ui';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <><Header /><main className="shell dashboard centered-page" id="main">
    <Card className="empty-state">
      <span className="icon-tile"><TriangleAlert size={25} aria-hidden="true" /></span>
      <h1 className="heading">Something went wrong</h1>
      <p>This page could not load. Try again or go back to Pravah.</p>
      <div className="page-actions"><Button onClick={reset}>Try again</Button><ButtonLink href="/" variant="secondary">Back to Pravah</ButtonLink></div>
    </Card>
  </main><Footer /></>;
}
