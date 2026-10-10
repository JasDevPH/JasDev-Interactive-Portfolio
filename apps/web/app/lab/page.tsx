import type { Metadata } from 'next';
import Link from 'next/link';

import { AuthPanel } from '@/components/lab/auth-panel';
import { CachePanel } from '@/components/lab/cache-panel';
import { DataPanel } from '@/components/lab/data-panel';
import { PaymentsPanel } from '@/components/lab/payments-panel';
import { PolyglotPanel } from '@/components/lab/polyglot-panel';
import { RateLimitPanel } from '@/components/lab/rate-limit-panel';
import { Container } from '@/components/section';
import { endpoints } from '@/lib/lab/endpoints';

export const metadata: Metadata = {
  title: 'Lab',
  description:
    'Live demos against real backends: payments, auth and token theft detection, rate limiting, caching, a polyglot race and data stores.',
  alternates: { canonical: '/lab' },
};

const toc = [
  ['payments', 'Payments'],
  ['auth', 'Auth & security'],
  ['rate-limit', 'Rate limiter'],
  ['cache', 'Cache'],
  ['polyglot', 'Polyglot race'],
  ['data', 'Data stores'],
  ['dashboard', 'Admin dashboard'],
  ['frontend', 'This site'],
] as const;

export default function LabPage() {
  return (
    <Container className="py-14 sm:py-20">
      <header className="max-w-3xl">
        <p className="text-sm font-medium text-primary">Lab</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Live skill demos</h1>
        <p className="mt-3 text-muted-foreground">
          Every panel calls the real gateway (Express), catalog (FastAPI) and engine (Go) services.
          The request console under each demo shows exactly what went over the wire: status,
          latency, headers and the JSON body.
        </p>
      </header>

      <nav aria-label="Lab demos" className="mt-8">
        <ul className="flex flex-wrap gap-2">
          {toc.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="inline-block rounded-full border px-3 py-1 text-sm text-muted-foreground outline-none hover:border-primary/40 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 flex flex-col gap-8">
        <PaymentsPanel />
        <AuthPanel />
        <RateLimitPanel />
        <CachePanel />
        <PolyglotPanel />
        <DataPanel />
        <section
          id="dashboard"
          aria-labelledby="dashboard-title"
          className="scroll-mt-24 rounded-2xl border bg-card p-5 sm:p-7"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-primary">
            Vite · React · TanStack Router, Query &amp; Table
          </p>
          <h2
            id="dashboard-title"
            className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            Admin dashboard
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            The single-page app I use to run this site: a live health board for every service, visit
            charts, a sortable and filterable orders table, and project editing with optimistic
            updates. Try it in read-only demo mode, with sample admin views over public data and
            every write disabled.
          </p>
          <a
            href={`${endpoints.dashboard}/demo`}
            className="mt-4 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Open the dashboard demo
          </a>
        </section>
        <section
          id="frontend"
          aria-labelledby="frontend-title"
          className="scroll-mt-24 rounded-2xl border bg-card p-5 sm:p-7"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-primary">
            Next.js · TypeScript · Tailwind
          </p>
          <h2 id="frontend-title" className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
            This site
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Server components with typed API clients validated by shared zod contracts, a Lighthouse
            score of 100 across the board, zero layout shift, light/dark themes and reduced-motion
            support. Browse the{' '}
            <Link className="text-primary underline-offset-4 hover:underline" href="/projects">
              projects
            </Link>{' '}
            to see it in action.
          </p>
        </section>
      </div>
    </Container>
  );
}
