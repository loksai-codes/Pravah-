import type { ReactNode } from 'react';
import Link from 'next/link';
import './styles.css';

export const metadata = { title: 'ChaiCart', description: 'A local tea store demo' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link className="brand" href="/">ChaiCart</Link>
          <nav aria-label="Store">
            <Link href="/signup">Sign up</Link>
            <Link href="/checkout">Checkout</Link>
            <Link href="/orders">Orders</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}