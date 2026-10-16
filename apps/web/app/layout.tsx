import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono, Unbounded } from 'next/font/google';
import type { ReactNode } from 'react';

import { Analytics } from '@/components/analytics';
import { Providers } from '@/components/providers';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { DEFAULT_OG_IMAGE, jsonLdScript, siteJsonLd } from '@/lib/seo';
import { site } from '@/lib/site';

import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'], display: 'swap' });
// Small labels only: not preloaded, so it never competes with the hero image on slow mobile
// connections (it swaps in moments later with a metric-matched fallback).
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
  preload: false,
});

/**
 * Display face for headlines (Kinetic redesign). Loaded as the single variable font file:
 * lighter than one file per weight, and avoids a Turbopack per-weight resolution failure on
 * Vercel builds.
 */
const unbounded = Unbounded({ variable: '--font-unbounded', subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} · ${site.role}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  keywords: [
    site.name,
    site.alternateName,
    'full-stack developer',
    'Philippines',
    'Next.js',
    'TypeScript',
    'Go',
    'Python',
    'PostgreSQL',
    'MongoDB',
    'portfolio',
  ],
  // Pages pass their own openGraph/twitter (lib/seo.ts); these cover anything that does not.
  openGraph: {
    type: 'website',
    siteName: site.name,
    locale: 'en_US',
    title: `${site.name} · ${site.role}`,
    description: site.description,
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${site.name} · ${site.role}`,
    description: site.description,
    images: [DEFAULT_OG_IMAGE.url],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#0b0b0d',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${unbounded.variable} flex min-h-dvh flex-col font-sans`}
      >
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(siteJsonLd())} />
        <Providers>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
