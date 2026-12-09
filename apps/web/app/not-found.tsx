import { Compass } from 'lucide-react';
import { ButtonLink, Card, Footer, Header } from './ui';

export default function NotFound() {
  return <><Header /><main className="shell dashboard centered-page" id="main">
    <Card className="empty-state">
      <span className="icon-tile"><Compass size={25} aria-hidden="true" /></span>
      <h1 className="heading">Page not found</h1>
      <p>This page may have moved, or you may not have access to it.</p>
      <ButtonLink href="/">Back to Pravah</ButtonLink>
    </Card>
  </main><Footer /></>;
}
