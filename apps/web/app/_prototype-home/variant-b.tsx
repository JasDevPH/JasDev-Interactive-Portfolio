'use client';

/**
 * PROTOTYPE variant B, "Blueprint": Archivo Narrow display type, indigo accent (the current
 * brand color, for comparison), engineering-drawing grid, spec sheets, a terminal-style status
 * panel and a pipeline for the process.
 */
import { ArrowRight } from 'lucide-react';
import { Archivo_Narrow } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

import { HEADLINE, INTRO, useLiveStatus, type HomeData } from './shared';

const display = Archivo_Narrow({
  weight: ['500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
});
const ACCENT = 'oklch(0.62 0.19 275)';

export const name = 'Blueprint';

/** Crosshair corner marks, like an engineering drawing. */
function Frame({ children, className }: { children: ReactNode; className?: string }) {
  const mark = 'absolute size-3 border-[var(--sig)]';
  return (
    <div className={cn('relative', className)}>
      <span aria-hidden className={cn(mark, '-top-1.5 -left-1.5 border-t border-l')} />
      <span aria-hidden className={cn(mark, '-top-1.5 -right-1.5 border-t border-r')} />
      <span aria-hidden className={cn(mark, '-bottom-1.5 -left-1.5 border-b border-l')} />
      <span aria-hidden className={cn(mark, '-right-1.5 -bottom-1.5 border-r border-b')} />
      {children}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="font-mono text-xs text-[var(--sig)]">{children}</p>;
}

export function VariantB(d: HomeData) {
  const { services, allUp } = useLiveStatus();
  return (
    <div style={{ ['--sig' as string]: ACCENT }}>
      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div
          aria-hidden
          className="absolute inset-0 opacity-60 [background-image:linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
        />
        <Container className="relative grid gap-12 py-16 sm:py-24 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <Label>{'// jay arnon sinahunon — full-stack developer'}</Label>
            <h1
              className={cn(
                display.className,
                'mt-4 text-5xl leading-[0.98] font-semibold tracking-tight text-balance sm:text-7xl',
              )}
            >
              {HEADLINE}
            </h1>
            <p className="mt-6 max-w-xl text-muted-foreground text-pretty">{INTRO}</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <PathButton
                href="/projects"
                k="01"
                who="Hiring?"
                what="See how I engineer"
                detail="Case studies, architecture, live demos"
              />
              <PathButton
                href="/contact"
                k="02"
                who="Have a project?"
                what="Let's scope it"
                detail="Requirements to deployment"
                primary
              />
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <Frame>
              <Image
                src={d.photo}
                alt={`Portrait of ${d.name}`}
                width={800}
                height={1000}
                priority
                sizes="(min-width: 1024px) 420px, 100vw"
                className="aspect-[5/4] w-full object-cover object-top"
              />
            </Frame>
            {/* Terminal-style status panel */}
            <div className="rounded-md border bg-card font-mono text-xs">
              <div className="flex items-center justify-between border-b px-3 py-2 text-muted-foreground">
                <span>$ curl /ready × 3</span>
                <span className={allUp ? 'text-[var(--sig)]' : ''}>
                  {services ? (allUp ? 'all systems operational' : 'degraded') : 'checking…'}
                </span>
              </div>
              <table className="w-full">
                <tbody>
                  {(services ?? []).map((s) => (
                    <tr key={s.id} className="border-b last:border-0">
                      <td className="px-3 py-1.5">{s.id}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{s.lang}</td>
                      <td
                        className={cn(
                          'px-3 py-1.5',
                          s.ok ? 'text-[var(--sig)]' : 'text-destructive',
                        )}
                      >
                        {s.ok ? '200 OK' : 'DOWN'}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {s.ms !== null ? `${s.ms}ms` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Container>
      </section>

      {/* Selected work: spec sheets */}
      <section className="border-b py-20">
        <Container>
          <Label>{'// 01 selected work'}</Label>
          <h2 className={cn(display.className, 'mt-2 text-4xl font-semibold tracking-tight')}>
            Shipped systems, with the numbers
          </h2>
          <div className="mt-10 grid gap-8 lg:grid-cols-3">
            {d.featured.map((p) => (
              <article key={p.slug} className="flex flex-col">
                <Frame className="mb-5">
                  <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                    {p.images[0] && (
                      <Image
                        src={p.images[0].src}
                        alt={p.images[0].alt}
                        fill
                        sizes="(min-width: 1024px) 360px, 100vw"
                        className="object-cover object-top"
                      />
                    )}
                  </div>
                </Frame>
                <h3 className={cn(display.className, 'text-2xl font-semibold')}>{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground line-clamp-3">
                  {p.summary}
                </p>
                <dl className="mt-4 divide-y border-y font-mono text-xs">
                  <Row k="role" v={p.role} />
                  <Row k="year" v={String(p.year)} />
                  {p.metrics.slice(0, 2).map((m) => (
                    <Row key={m.label} k={m.label.toLowerCase()} v={m.value} accent />
                  ))}
                  <Row k="stack" v={p.stack.slice(0, 4).join(', ')} />
                </dl>
                <Link
                  href={`/projects/${p.slug}`}
                  className="mt-4 inline-flex items-center gap-1 font-mono text-xs text-[var(--sig)] hover:underline"
                >
                  open case study <ArrowRight className="size-3" />
                </Link>
              </article>
            ))}
          </div>
        </Container>
      </section>

      {/* Lab teaser: endpoint list */}
      <section className="border-b py-20">
        <Container className="grid gap-10 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <Label>{'// 02 proof you can try'}</Label>
            <h2 className={cn(display.className, 'mt-2 text-4xl font-semibold tracking-tight')}>
              The Lab calls real services
            </h2>
            <p className="mt-3 text-muted-foreground">
              Payments with signed webhooks, JWT rotation, rate limits, caching and a race between
              three languages. Every request shows up in a live console.
            </p>
          </div>
          <ul className="rounded-md border bg-card font-mono text-sm">
            {d.skills.map((s) => (
              <li key={s.id} className="border-b last:border-0">
                <Link
                  href={s.href}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/60"
                >
                  <span>
                    <span className="text-[var(--sig)]">run</span> {s.id}
                    <span className="ml-3 hidden text-xs text-muted-foreground sm:inline">
                      {s.blurb}
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* How I work: pipeline */}
      <section className="border-b py-20">
        <Container>
          <Label>{'// 03 how i work'}</Label>
          <h2 className={cn(display.className, 'mt-2 text-4xl font-semibold tracking-tight')}>
            A pipeline from requirements to production
          </h2>
          <ol className="relative mt-12 grid gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            <span
              aria-hidden
              className="absolute top-3 right-0 left-0 hidden h-px bg-[var(--sig)]/40 lg:block"
            />
            {d.stages.map((s, i) => (
              <li key={s.id} className="relative pr-6">
                <span className="relative z-10 grid size-6 place-items-center rounded-full border border-[var(--sig)] bg-background font-mono text-[10px] text-[var(--sig)]">
                  {i + 1}
                </span>
                <h3 className={cn(display.className, 'mt-4 text-lg font-semibold')}>{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Experience: git log */}
      <section className="border-b py-20">
        <Container className="grid gap-10 lg:grid-cols-2">
          <div>
            <Label>{'// 04 experience'}</Label>
            <ul className="mt-6 font-mono text-sm">
              {d.experience.map((e) => (
                <li key={e.id} className="border-l-2 border-[var(--sig)]/40 py-3 pl-4">
                  <p className="text-xs text-muted-foreground">{e.period}</p>
                  <p>
                    <span className="text-[var(--sig)]">feat:</span> {e.role} @ {e.company}
                  </p>
                  <p className="mt-1 font-sans text-sm text-muted-foreground">{e.headline}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <Label>{'// awards'}</Label>
            <ul className="mt-6 grid gap-2 sm:grid-cols-2">
              {d.awards.map((a) => (
                <li key={`${a.title}-${a.event}`} className="rounded-md border p-3">
                  <p className={cn(display.className, 'text-lg font-semibold')}>{a.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.event} · {a.date}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* CTA */}
      <section className="py-24">
        <Container>
          <Frame className="p-10 sm:p-14">
            <Label>{'$ contact --start'}</Label>
            <h2 className={cn(display.className, 'mt-3 text-5xl font-semibold tracking-tight')}>
              Tell me what you&apos;re building.
            </h2>
            <p className="mt-3 text-muted-foreground">
              Confirmation right away, a personal reply within 1–2 business days.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/contact"
                className="inline-flex h-11 items-center gap-2 rounded-md bg-[var(--sig)] px-5 font-medium text-white"
              >
                Get in touch <ArrowRight className="size-4" />
              </Link>
              <a
                href="/resume.pdf"
                className="inline-flex h-11 items-center rounded-md border px-5 font-medium"
              >
                Résumé (PDF)
              </a>
            </div>
          </Frame>
        </Container>
      </section>
    </div>
  );
}

function PathButton({
  href,
  k,
  who,
  what,
  detail,
  primary,
}: {
  href: string;
  k: string;
  who: string;
  what: string;
  detail: string;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group rounded-md border p-4 transition-colors',
        primary
          ? 'border-[var(--sig)] bg-[var(--sig)] text-white'
          : 'bg-card hover:border-[var(--sig)]',
      )}
    >
      <span className="flex items-center justify-between font-mono text-xs opacity-80">
        <span>
          [{k}] {who}
        </span>
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
      <span className={cn(display.className, 'mt-2 block text-2xl font-semibold')}>{what}</span>
      <span className="mt-1 block text-xs opacity-75">{detail}</span>
    </Link>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className={cn('text-right', accent && 'text-[var(--sig)]')}>{v}</dd>
    </div>
  );
}
