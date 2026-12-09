import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const inter = localFont({ src: './fonts/inter.woff2', variable: '--font-inter', weight: '100 900', display: 'swap' });
const space = localFont({ src: './fonts/space-grotesk.woff2', variable: '--font-space', weight: '300 700', display: 'swap' });
const mono = localFont({ src: './fonts/jetbrains-mono.woff2', variable: '--font-jetbrains', weight: '100 800', display: 'swap', preload: false });

export const metadata: Metadata = {
  title: 'Pravah — Privacy engineering',
  description: 'Map personal data flows, review privacy findings, and verify supported fixes.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${space.variable} ${mono.variable}`}>
    <body><a className="skip-link" href="#main">Skip to content</a>{children}</body>
  </html>;
}
