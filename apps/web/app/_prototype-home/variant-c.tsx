'use client';

/**
 * PROTOTYPE variant C, "Swiss bold": Bricolage Grotesque display type, vermilion accent,
 * split-screen hero with a full-width live status band, asymmetric work layout, oversized
 * numerals and a full-bleed call to action.
 */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Bricolage_Grotesque } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';

import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

import { INTRO, useLiveStatus, type HomeData } from './shared';

const display = Bricolage_Grotesque({ subsets: ['latin'], display: 'swap' });
const SIG = 'oklch(0.64 0.21 33)';

export const name = 'Swiss bold';

export function VariantC(d: HomeData) {
  const { services, allUp } = useLiveStatus();
  const [lead, ...rest] = d.featured;
  return (
    <div style={{ ['--sig' as string]: SIG }}>
      {/* Hero: split screen */}
      <section className="grid lg:min-h-[78vh] lg:grid-cols-2">
        <div className="relative min-h-[60vh] bg-muted lg:min-h-0">
          <Image
            src={d.photo}
            alt={`Portrait of ${d.name}`}
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover object-[50%_20%]"
          />
          <span className="absolute bottom-4 left-4 rounded-full bg-background px-3 py-1 text-xs font-medium">
            {d.name} · Antipolo City, PH
          </span>
        </div>
        <div className="flex flex-col justify-center px-4 py-14 sm:px-10 lg:px-14">
          <h1
            className={cn(
              display.className,
              'text-4xl leading-[0.95] font-extrabold tracking-tight text-balance break-words sm:text-6xl xl:text-7xl',
            )}
          >
            I build production-grade web platforms,{' '}
            <span className="text-[var(--sig)]">from requirements to deployment.</span>
          </h1>
          <p className="mt-6 max-w-lg text-muted-foreground text-pretty">{INTRO}</p>
          <div className="mt-10 flex flex-col divide-y border-y">
            <Link href="/projects" className="group flex items-center justify-between py-5">
              <span>
                <span className="text-sm text-muted-foreground">Hiring?</span>
                <span className={cn(display.className, 'block text-2xl font-bold')}>
                  See how I engineer
                </span>
              </span>
              <span className="grid size-11 place-items-center rounded-full border transition-colors group-hover:border-foreground">
                <ArrowRight className="size-5" />
              </span>
            </Link>
            <Link href="/contact" className="group flex items-center justify-between py-5">
              <span>
                <span className="text-sm text-muted-foreground">Have a project?</span>
                <span className={cn(display.className, 'block text-2xl font-bold')}>
                  Let&apos;s scope it
                </span>
              </span>
              <span className="grid size-11 place-items-center rounded-full bg-[var(--sig)] text-white transition-transform group-hover:scale-105">
                <ArrowRight className="size-5" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Live status band */}
      <section aria-label="Live backend status" className="border-y bg-foreground text-background">
        <Container className="flex flex-wrap items-center gap-x-10 gap-y-2 py-4 text-sm">
          <span className="flex items-center gap-2 font-semibold">
            <span className="relative flex size-2.5">
              <span
                className={cn(
                  'absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:animate-none',
                  allUp ? 'bg-[var(--sig)]' : 'bg-background',
                )}
              />
              <span className="relative inline-flex size-2.5 rounded-full bg-[var(--sig)]" />
            </span>
            {services ? (allUp ? 'All systems operational' : 'Some systems degraded') : 'Checking…'}
          </span>
          {(services ?? []).map((s) => (
            <span key={s.id} className="flex items-baseline gap-2">
              <span className="opacity-60">
                {s.name} ({s.lang})
              </span>
              <span className={cn(display.className, 'text-lg font-bold tabular-nums')}>
                {s.ms !== null ? `${s.ms} ms` : 'down'}
              </span>
            </span>
          ))}
        </Container>
      </section>

      {/* Selected work: asymmetric */}
      <section className="py-20">
        <Container>
          <h2 className={cn(display.className, 'text-5xl font-extrabold tracking-tight')}>
            Selected work
          </h2>
          <div className="mt-10 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            {lead && <WorkTile p={lead} large />}
            <div className="grid gap-6">
              {rest.map((p) => (
                <WorkTile key={p.slug} p={p} />
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Lab teaser */}
      <section className="border-t py-20">
        <Container className="grid gap-10 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-20">
          <p className={cn(display.className, 'text-[9rem] leading-none font-extrabold')}>
            {d.skills.length}
            <span className="block text-2xl font-bold">live demos in the Lab</span>
          </p>
          <div>
            <p className="text-lg text-muted-foreground">
              Not screenshots: each demo calls a deployed backend and shows every request.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {d.skills.map((s) => (
                <li key={s.id}>
                  <Link
                    href={s.href}
                    className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors hover:border-[var(--sig)] hover:text-[var(--sig)]"
                  >
                    {s.title} <ArrowUpRight className="size-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* How I work: oversized numerals */}
      <section className="border-t py-20">
        <Container>
          <h2 className={cn(display.className, 'text-5xl font-extrabold tracking-tight')}>
            How I work
          </h2>
          <ol className="mt-10">
            {d.stages.map((s, i) => (
              <li
                key={s.id}
                className="grid gap-2 border-t py-6 sm:grid-cols-[6rem_18rem_1fr] sm:items-baseline sm:gap-8"
              >
                <span
                  className={cn(display.className, 'text-5xl font-extrabold text-[var(--sig)]')}
                >
                  {i + 1}
                </span>
                <h3 className={cn(display.className, 'text-xl font-bold')}>{s.title}</h3>
                <p className="text-muted-foreground">{s.summary}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Experience / awards / education */}
      <section className="border-t py-20">
        <Container className="grid gap-12 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <h2 className={cn(display.className, 'text-3xl font-extrabold')}>Experience</h2>
            <ul className="mt-6 grid gap-6">
              {d.experience.map((e) => (
                <li key={e.id}>
                  <p className="text-sm text-muted-foreground">{e.period}</p>
                  <p className={cn(display.className, 'text-xl font-bold')}>
                    {e.role}, {e.company}
                  </p>
                  <p className="mt-1 text-muted-foreground">{e.headline}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className={cn(display.className, 'text-3xl font-extrabold')}>Recognition</h2>
            <ul className="mt-6 grid gap-3">
              {d.awards.map((a) => (
                <li key={`${a.title}-${a.event}`} className="border-l-4 border-[var(--sig)] pl-3">
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-sm text-muted-foreground">{a.event}</p>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* CTA: full bleed */}
      <section className="bg-[var(--sig)] py-24 text-white">
        <Container className="flex flex-wrap items-end justify-between gap-8">
          <div>
            <h2
              className={cn(
                display.className,
                'max-w-2xl text-5xl leading-[0.95] font-extrabold tracking-tight sm:text-7xl',
              )}
            >
              Let&apos;s build it.
            </h2>
            <p className="mt-4 text-white/85">
              Confirmation right away. A personal reply within 1–2 business days.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/contact"
              className="inline-flex h-14 items-center gap-2 rounded-full bg-white px-8 text-lg font-semibold text-neutral-950"
            >
              Get in touch <ArrowRight className="size-5" />
            </Link>
            <a
              href="/resume.pdf"
              className="inline-flex h-14 items-center rounded-full border border-white/60 px-8 text-lg font-semibold"
            >
              Résumé
            </a>
          </div>
        </Container>
      </section>
    </div>
  );
}

function WorkTile({ p, large }: { p: HomeData['featured'][number]; large?: boolean }) {
  return (
    <Link
      href={`/projects/${p.slug}`}
      className="group relative flex min-h-72 flex-col justify-end overflow-hidden rounded-2xl bg-muted"
    >
      {p.images[0] && (
        <Image
          src={p.images[0].src}
          alt={p.images[0].alt}
          fill
          sizes={large ? '(min-width: 1024px) 700px, 100vw' : '(min-width: 1024px) 440px, 100vw'}
          className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
      <div className={cn('relative p-6 text-white', large && 'p-8')}>
        <p className="text-sm text-white/75">
          {p.category} · {p.year}
        </p>
        <h3
          className={cn(
            display.className,
            'font-extrabold tracking-tight',
            large ? 'text-4xl' : 'text-2xl',
          )}
        >
          {p.title}
        </h3>
        {large && <p className="mt-2 max-w-lg text-white/85 line-clamp-2">{p.summary}</p>}
        {p.metrics[0] && (
          <p className="mt-3 text-sm">
            <span className={cn(display.className, 'text-2xl font-bold text-[var(--sig)]')}>
              {p.metrics[0].value}
            </span>{' '}
            {p.metrics[0].label}
          </p>
        )}
      </div>
    </Link>
  );
}
