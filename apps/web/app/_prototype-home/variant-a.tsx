'use client';

/**
 * PROTOTYPE variant A, "Editorial": Instrument Serif display type, live-green accent, magazine
 * layout with hairline rules and numbered rows instead of card grids.
 */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Instrument_Serif } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';

import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

import { INTRO, useLiveStatus, type HomeData } from './shared';

const display = Instrument_Serif({ weight: '400', subsets: ['latin'], display: 'swap' });
const ACCENT = 'oklch(0.66 0.17 150)';

export const name = 'Editorial';

export function VariantA(d: HomeData) {
  const { services, allUp } = useLiveStatus();
  return (
    <div style={{ ['--sig' as string]: ACCENT }}>
      {/* Hero */}
      <section className="border-b">
        <Container className="pt-16 pb-12 sm:pt-24">
          <p className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span
              className={cn(
                'size-2 rounded-full',
                allUp ? 'bg-[var(--sig)]' : 'bg-muted-foreground',
              )}
            />
            {d.name} · Full-stack developer · Available for roles and projects
          </p>
          <h1
            className={cn(
              display.className,
              'mt-6 text-5xl leading-[1.02] tracking-tight text-balance sm:text-7xl lg:text-[5.5rem]',
            )}
          >
            I build <em className="text-[var(--sig)]">production-grade</em> web platforms, from
            requirements to deployment.
          </h1>
          <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-start">
            <div className="max-w-xl">
              <p className="text-lg leading-relaxed text-muted-foreground text-pretty">{INTRO}</p>
              <div className="mt-8 grid border-t sm:grid-cols-2">
                <Link
                  href="/projects"
                  className="group flex items-center justify-between gap-4 border-b py-5 sm:border-r sm:pr-6"
                >
                  <span>
                    <span className="block font-mono text-xs text-muted-foreground">Hiring?</span>
                    <span className="mt-1 block text-lg font-medium">See how I engineer</span>
                  </span>
                  <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/contact"
                  className="group flex items-center justify-between gap-4 border-b py-5 sm:pl-6"
                >
                  <span>
                    <span className="block font-mono text-xs text-muted-foreground">
                      Have a project?
                    </span>
                    <span className="mt-1 block text-lg font-medium">Let&apos;s scope it</span>
                  </span>
                  <ArrowRight className="size-5 text-[var(--sig)] transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </div>
            {/* Portrait with the live status ledger running across its foot */}
            <figure className="relative">
              <Image
                src={d.photo}
                alt={`Portrait of ${d.name}`}
                width={800}
                height={1000}
                priority
                sizes="(min-width: 1024px) 352px, 100vw"
                className="aspect-4/5 w-full object-cover grayscale-[15%]"
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-background/85 p-3 font-mono text-[11px] backdrop-blur">
                <p className="mb-1.5 text-muted-foreground">Live backends · checked every 8s</p>
                <ul className="grid grid-cols-3 gap-2">
                  {(services ?? []).map((s) => (
                    <li key={s.id}>
                      <span className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            s.ok ? 'bg-[var(--sig)]' : 'bg-destructive',
                          )}
                        />
                        {s.lang}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {s.ms !== null ? `${s.ms} ms` : 'down'}
                      </span>
                    </li>
                  ))}
                  {!services && <li className="col-span-3 text-muted-foreground">Checking…</li>}
                </ul>
              </figcaption>
            </figure>
          </div>
        </Container>
      </section>

      {/* Selected work */}
      <section className="border-b py-20">
        <Container>
          <SectionTitle n="01" title="Selected work" />
          <ol className="mt-10 divide-y border-y">
            {d.featured.map((p, i) => (
              <li key={p.slug} className="grid gap-8 py-10 lg:grid-cols-[1fr_1.1fr]">
                <div className={cn(i % 2 === 1 && 'lg:order-2')}>
                  <p className="font-mono text-xs text-muted-foreground">
                    {p.category} · {p.year} · {p.role}
                  </p>
                  <h3 className={cn(display.className, 'mt-2 text-4xl tracking-tight')}>
                    {p.title}
                  </h3>
                  <p className="mt-4 leading-relaxed text-muted-foreground text-pretty">
                    {p.problem ?? p.summary}
                  </p>
                  {p.metrics.length > 0 && (
                    <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
                      {p.metrics.slice(0, 3).map((m) => (
                        <div key={m.label}>
                          <dt className="text-xs text-muted-foreground">{m.label}</dt>
                          <dd className={cn(display.className, 'text-4xl text-[var(--sig)]')}>
                            {m.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <Link
                    href={`/projects/${p.slug}`}
                    className="mt-6 inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
                  >
                    Read the case study <ArrowUpRight className="size-4" />
                  </Link>
                </div>
                {p.images[0] && (
                  <div className="relative aspect-[16/10] overflow-hidden border bg-muted">
                    <Image
                      src={p.images[0].src}
                      alt={p.images[0].alt}
                      fill
                      sizes="(min-width: 1024px) 560px, 100vw"
                      className="object-cover object-top"
                    />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Lab teaser */}
      <section className="border-b py-20">
        <Container>
          <SectionTitle
            n="02"
            title="Proof you can try"
            aside="Every row runs against a real, deployed backend."
          />
          <ul className="mt-10 border-t">
            {d.skills.map((s) => (
              <li key={s.id}>
                <Link
                  href={s.href}
                  className="group grid items-baseline gap-2 border-b py-4 sm:grid-cols-[14rem_1fr_auto]"
                >
                  <span className="text-lg font-medium">{s.title}</span>
                  <span className="text-sm text-muted-foreground">{s.blurb}</span>
                  <span className="font-mono text-xs text-muted-foreground group-hover:text-[var(--sig)]">
                    {s.stack.join(' · ')} →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* How I work */}
      <section className="border-b py-20">
        <Container>
          <SectionTitle n="03" title="How I work" aside="From requirements to production." />
          <ol className="mt-10 grid gap-x-16 sm:grid-cols-2">
            {d.stages.map((s, i) => (
              <li key={s.id} className="grid grid-cols-[3.5rem_1fr] gap-2 border-t py-6">
                <span className={cn(display.className, 'text-3xl text-[var(--sig)]')}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3 className="font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.summary}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Experience + awards */}
      <section className="border-b py-20">
        <Container>
          <SectionTitle n="04" title="Experience and recognition" />
          <table className="mt-10 w-full border-t text-left text-sm">
            <tbody>
              {d.experience.map((e) => (
                <tr key={e.id} className="border-b align-top">
                  <td className="w-44 py-4 pr-4 font-mono text-xs text-muted-foreground">
                    {e.period}
                  </td>
                  <td className="py-4 pr-4">
                    <span className="font-medium">{e.role}</span>
                    <span className="text-muted-foreground"> · {e.company}</span>
                    <p className="mt-1 text-muted-foreground">{e.headline}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-8 text-sm leading-loose text-muted-foreground">
            {d.awards.map((a, i) => (
              <span key={`${a.title}-${a.event}`}>
                <span className="font-medium text-foreground">{a.title}</span>, {a.event}
                {i < d.awards.length - 1 && <span className="mx-3 text-[var(--sig)]">/</span>}
              </span>
            ))}
          </p>
        </Container>
      </section>

      {/* CTA */}
      <section className="py-24">
        <Container>
          <h2 className={cn(display.className, 'max-w-3xl text-5xl tracking-tight sm:text-6xl')}>
            Have something to build? <em className="text-[var(--sig)]">Let&apos;s talk.</em>
          </h2>
          <p className="mt-4 text-muted-foreground">
            You&apos;ll get a confirmation right away and a personal reply within 1–2 business days.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Link
              href="/contact"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-foreground px-6 font-medium text-background"
            >
              Get in touch <ArrowRight className="size-4" />
            </Link>
            <a href="/resume.pdf" className="font-medium underline-offset-4 hover:underline">
              Download résumé
            </a>
          </div>
        </Container>
      </section>
    </div>
  );
}

function SectionTitle({ n, title, aside }: { n: string; title: string; aside?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-4">
      <h2 className={cn(display.className, 'text-4xl tracking-tight sm:text-5xl')}>
        <span className="mr-4 font-mono text-sm text-[var(--sig)] align-middle">{n}</span>
        {title}
      </h2>
      {aside && <p className="text-sm text-muted-foreground">{aside}</p>}
    </div>
  );
}
