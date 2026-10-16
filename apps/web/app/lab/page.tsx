import { ArrowUpRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthPanel } from '@/components/lab/auth-panel';
import { CachePanel } from '@/components/lab/cache-panel';
import { DataPanel } from '@/components/lab/data-panel';
import { LabHeading } from '@/components/lab/panel';
import { PaymentsPanel } from '@/components/lab/payments-panel';
import { PolyglotPanel } from '@/components/lab/polyglot-panel';
import { RateLimitPanel } from '@/components/lab/rate-limit-panel';
import { Container } from '@/components/section';
import { StatusDot } from '@/components/status-dot';
import { endpoints } from '@/lib/lab/endpoints';
import { LAB_SECTIONS } from '@/lib/lab/sections';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Lab',
  description:
    'Live demos on real backends: payments with signed webhooks, JWT rotation and theft detection, rate limiting, caching and a TypeScript, Python and Go race.',
  path: '/lab',
});

/** Lab (Kinetic reskin): dark header with live status, sticky demo nav, numbered panels. */
export default function LabPage() {
  return (
    <>
      <header className="dark bg-background text-foreground">
        <Container className="py-16 sm:py-20">
          <p className="font-mono text-xs text-muted-foreground">LAB · LIVE SKILL DEMOS</p>
          <h1 className="mt-4 font-display text-5xl font-extrabold tracking-tight sm:text-8xl">
            Lab<span className="text-brand">.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
            Every panel calls the real gateway (Express), catalog (FastAPI) and engine (Go)
            services. The request console under each demo shows exactly what went over the wire:
            status, latency, headers and the JSON body.
          </p>
          <StatusDot className="mt-8 text-muted-foreground" />
        </Container>
      </header>

      {/* Sticky under the site header, so any demo is one tap away. */}
      <nav
        aria-label="Lab demos"
        className="sticky top-16 z-30 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70"
      >
        <Container>
          <ul className="flex gap-2 overflow-x-auto py-3 [scrollbar-width:none]">
            {LAB_SECTIONS.map(([id, label], i) => (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm text-muted-foreground outline-none hover:border-primary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="font-mono text-[10px] text-brand">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </nav>

      <Container className="flex flex-col gap-8 py-12 sm:py-16">
        <PaymentsPanel />
        <AuthPanel />
        <RateLimitPanel />
        <CachePanel />
        <PolyglotPanel />
        <DataPanel />

        <section
          id="dashboard"
          aria-labelledby="dashboard-title"
          className="scroll-mt-32 rounded-3xl border bg-card p-5 sm:p-8"
        >
          <LabHeading
            id="dashboard"
            eyebrow="Vite · React · TanStack Router, Query & Table"
            title="Admin dashboard"
            description={
              <p>
                The single-page app I use to run this site: a live health board for every service,
                visit charts, a sortable and filterable orders table, project editing with
                optimistic updates, and the contact inbox. Try it in read-only demo mode, with
                sample admin views over public data and every write disabled.
              </p>
            }
          />
          <a
            href={`${endpoints.dashboard}/demo`}
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Open the dashboard demo <ArrowUpRight aria-hidden className="size-4" />
          </a>
        </section>

        <section
          id="frontend"
          aria-labelledby="frontend-title"
          className="scroll-mt-32 rounded-3xl border bg-card p-5 sm:p-8"
        >
          <LabHeading
            id="frontend"
            eyebrow="Next.js · TypeScript · Tailwind"
            title="This site"
            description={
              <p>
                Server components with typed API clients validated by shared zod contracts, zero
                layout shift, light and dark themes, and reduced-motion support throughout. Browse
                the{' '}
                <Link
                  className="text-brand underline decoration-brand/50 underline-offset-4 hover:decoration-brand"
                  href="/projects"
                >
                  case studies
                </Link>{' '}
                to see it in action.
              </p>
            }
          />
        </section>
      </Container>
    </>
  );
}
