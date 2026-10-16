'use client';

/**
 * PROTOTYPE variant E, "Aurora": animated aurora background with a cursor spotlight that
 * reveals a grid, word-by-word headline, a parallax portrait with floating glass status chips,
 * scroll-stacking case studies and a pinned horizontal "How I work" track. Plus Jakarta Sans,
 * fuchsia-to-amber accent.
 */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';
import { useRef } from 'react';

import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

import { CountUp, Magnetic, Reveal } from './motion-kit';
import { INTRO, useLiveStatus, type HomeData } from './shared';

const display = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '700', '800'],
  display: 'swap',
});
export const name = 'Aurora';

const GRADIENT = 'bg-gradient-to-r from-fuchsia-400 via-rose-400 to-amber-300';
const WORDS = 'I build production-grade web platforms, from requirements to deployment.'.split(' ');

function Aurora() {
  const reduce = useReducedMotion();
  const blob = (cls: string, path: { x: number[]; y: number[] }, duration: number) => (
    <motion.div
      aria-hidden
      className={cn('absolute rounded-full blur-3xl', cls)}
      animate={reduce ? {} : path}
      transition={{ duration, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
    />
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {blob(
        '-top-32 -left-24 size-[34rem] bg-fuchsia-600/35',
        { x: [0, 120, -40], y: [0, 60, 120] },
        18,
      )}
      {blob(
        'top-10 right-[-10rem] size-[30rem] bg-amber-500/25',
        { x: [0, -100, 40], y: [0, 120, -20] },
        22,
      )}
      {blob(
        'bottom-[-12rem] left-1/3 size-[36rem] bg-violet-700/35',
        { x: [0, 80, -80], y: [0, -60, 20] },
        26,
      )}
    </div>
  );
}

export function VariantE(d: HomeData) {
  const { services, allUp } = useLiveStatus();
  const reduce = useReducedMotion();

  // Cursor-driven parallax for the portrait stack and the spotlight position.
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 15 });
  const sy = useSpring(my, { stiffness: 60, damping: 15 });
  const near = { x: useTransform(sx, (v) => v * 30), y: useTransform(sy, (v) => v * 30) };
  const far = { x: useTransform(sx, (v) => v * -14), y: useTransform(sy, (v) => v * -14) };
  const hero = useRef<HTMLElement>(null);

  // Pinned horizontal track for the process.
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const trackX = useTransform(scrollYProgress, [0, 1], ['0%', '-72%']);

  return (
    <div>
      {/* Hero */}
      <section
        ref={hero}
        className="relative isolate overflow-hidden bg-[#0b0614] text-white"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          mx.set((e.clientX - r.left) / r.width - 0.5);
          my.set((e.clientY - r.top) / r.height - 0.5);
          e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
          e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
        }}
      >
        <Aurora />
        {/* Spotlight: a grid visible only around the cursor */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 [background-image:linear-gradient(rgba(255,255,255,.07)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.07)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(260px_circle_at_var(--mx,50%)_var(--my,40%),black,transparent)]"
        />
        <Container className="relative grid min-h-[calc(100svh-4rem)] items-center gap-14 py-20 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs backdrop-blur">
              <span
                className={cn('size-1.5 rounded-full', allUp ? 'bg-emerald-400' : 'bg-white/40')}
              />
              {d.name} · open to roles and projects
            </span>
            <h1
              className={cn(
                display.className,
                'mt-6 text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl xl:text-6xl',
              )}
            >
              {WORDS.map((w, i) => {
                const highlight = w.startsWith('production');
                return (
                  <motion.span
                    key={`${w}-${i}`}
                    className={cn(
                      'inline-block pr-[0.25em]',
                      highlight && `${GRADIENT} bg-clip-text text-transparent`,
                    )}
                    initial={reduce ? false : { opacity: 0, y: 24, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    transition={{ duration: 0.6, delay: 0.15 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {w}
                  </motion.span>
                );
              })}
            </h1>
            <p className="mt-6 max-w-xl text-white/65 text-pretty">{INTRO}</p>
            <div className="mt-10 grid max-w-xl gap-3 sm:grid-cols-2">
              <Link
                href="/projects"
                className="group rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur transition-colors hover:bg-white/10"
              >
                <span className="text-xs text-white/55">Hiring?</span>
                <span className="mt-1 flex items-center justify-between font-semibold">
                  See how I engineer{' '}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
              <Link
                href="/contact"
                className={cn(
                  'group rounded-2xl p-5 text-black transition-transform hover:-translate-y-0.5',
                  GRADIENT,
                )}
              >
                <span className="text-xs text-black/60">Have a project?</span>
                <span className="mt-1 flex items-center justify-between font-semibold">
                  Let&apos;s scope it{' '}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </div>
          </div>

          {/* Parallax portrait stack */}
          <div className="relative mx-auto w-full max-w-sm">
            <motion.div
              style={reduce ? {} : far}
              className={cn('absolute -inset-6 rounded-[2.5rem] opacity-60 blur-2xl', GRADIENT)}
            />
            <motion.div
              style={reduce ? {} : far}
              className="relative overflow-hidden rounded-[2rem] border border-white/15"
            >
              <Image
                src={d.photo}
                alt={`Portrait of ${d.name}`}
                width={800}
                height={1000}
                priority
                sizes="384px"
                className="aspect-4/5 w-full object-cover"
              />
            </motion.div>
            <motion.ul
              style={reduce ? {} : near}
              className="absolute -bottom-8 -left-6 space-y-2 sm:-left-14"
            >
              {(services ?? []).map((s) => (
                <li
                  key={s.id}
                  className="flex items-center gap-3 rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs shadow-xl backdrop-blur-md"
                >
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      s.ok ? 'bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400' : 'bg-red-400',
                    )}
                  />
                  <span className="w-20 text-white/70">{s.lang}</span>
                  <span className="font-mono tabular-nums">
                    {s.ms !== null ? `${s.ms} ms` : 'down'}
                  </span>
                </li>
              ))}
            </motion.ul>
          </div>
        </Container>
      </section>

      {/* Selected work: cards stack as you scroll */}
      <section className="py-24">
        <Container>
          <Reveal>
            <h2
              className={cn(
                display.className,
                'text-4xl font-extrabold tracking-tight sm:text-5xl',
              )}
            >
              Selected work
            </h2>
            <p className="mt-2 text-muted-foreground">Keep scrolling: the case studies stack.</p>
          </Reveal>
          <div className="mt-12">
            {d.featured.map((p, i) => (
              <div key={p.slug} className="sticky mb-10" style={{ top: `${6 + i * 1.5}rem` }}>
                <Link
                  href={`/projects/${p.slug}`}
                  className="group grid overflow-hidden rounded-3xl border bg-card shadow-xl md:grid-cols-2"
                >
                  <div className="flex flex-col p-8 sm:p-10">
                    <p className="text-sm text-muted-foreground">
                      0{i + 1} · {p.category} · {p.year}
                    </p>
                    <h3
                      className={cn(
                        display.className,
                        'mt-2 text-3xl font-extrabold tracking-tight',
                      )}
                    >
                      {p.title}
                    </h3>
                    <p className="mt-3 flex-1 text-muted-foreground line-clamp-4">{p.summary}</p>
                    <div className="mt-6 flex gap-8">
                      {p.metrics.slice(0, 3).map((m) => (
                        <div key={m.label}>
                          <CountUp
                            value={m.value}
                            className={cn(
                              display.className,
                              'text-3xl font-extrabold text-fuchsia-600 dark:text-fuchsia-400',
                            )}
                          />
                          <p className="text-xs text-muted-foreground">{m.label}</p>
                        </div>
                      ))}
                    </div>
                    <span className="mt-6 inline-flex items-center gap-1 text-sm font-semibold">
                      Read the case study <ArrowUpRight className="size-4" />
                    </span>
                  </div>
                  <div className="relative min-h-64 bg-muted">
                    {p.images[0] && (
                      <Image
                        src={p.images[0].src}
                        alt={p.images[0].alt}
                        fill
                        sizes="(min-width: 768px) 560px, 100vw"
                        className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                      />
                    )}
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Lab teaser: two marquees */}
      <section className="overflow-hidden border-y bg-[#0b0614] py-20 text-white">
        <Container>
          <Reveal>
            <h2
              className={cn(
                display.className,
                'text-4xl font-extrabold tracking-tight sm:text-5xl',
              )}
            >
              Seven demos.{' '}
              <span className={cn(GRADIENT, 'bg-clip-text text-transparent')}>All live.</span>
            </h2>
          </Reveal>
        </Container>
        {[0, 1].map((row) => (
          <div
            key={row}
            className="mt-8 flex w-max gap-4 [animation:var(--marquee)] hover:[animation-play-state:paused] motion-reduce:[animation:none]"
            style={{
              ['--marquee' as string]: `prototype-marquee ${row ? 46 : 38}s linear infinite ${row ? 'reverse' : 'normal'}`,
            }}
          >
            {[...d.skills, ...d.skills].map((s, i) => (
              <Link
                key={`${s.id}-${i}`}
                href={s.href}
                className="w-72 shrink-0 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur transition-colors hover:border-fuchsia-400/50"
              >
                <p className="font-semibold">{s.title}</p>
                <p className="mt-1 text-sm text-white/55">{s.blurb}</p>
                <p className="mt-3 font-mono text-xs text-amber-300">{s.stack.join(' · ')}</p>
              </Link>
            ))}
          </div>
        ))}
        <style>{`@keyframes prototype-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
      </section>

      {/* How I work: pinned horizontal track on desktop, list on mobile */}
      <section ref={track} className="relative hidden h-[300vh] lg:block">
        <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden">
          <Container>
            <h2
              className={cn(
                display.className,
                'text-4xl font-extrabold tracking-tight sm:text-5xl',
              )}
            >
              How I work
            </h2>
          </Container>
          <motion.ol
            style={{ x: reduce ? 0 : trackX }}
            className="mt-12 flex w-max gap-6 pl-[max(1.5rem,calc((100vw_-_72rem)/2_+_1.5rem))]"
          >
            {d.stages.map((s, i) => (
              <li
                key={s.id}
                className="flex h-80 w-80 shrink-0 flex-col rounded-3xl border bg-card p-8"
              >
                <span
                  className={cn(
                    display.className,
                    GRADIENT,
                    'bg-clip-text text-6xl font-extrabold text-transparent',
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-auto text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.summary}</p>
              </li>
            ))}
          </motion.ol>
        </div>
      </section>
      <section className="py-20 lg:hidden">
        <Container>
          <h2 className={cn(display.className, 'text-4xl font-extrabold tracking-tight')}>
            How I work
          </h2>
          <ol className="mt-8 space-y-4">
            {d.stages.map((s, i) => (
              <li key={s.id} className="rounded-2xl border bg-card p-5">
                <span
                  className={cn(
                    display.className,
                    GRADIENT,
                    'bg-clip-text text-3xl font-extrabold text-transparent',
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-2 font-bold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Experience + awards */}
      <section className="border-t py-24">
        <Container className="grid gap-12 lg:grid-cols-2">
          <div>
            <h2 className={cn(display.className, 'text-3xl font-extrabold')}>Experience</h2>
            <ul className="mt-8 space-y-4">
              {d.experience.map((e, i) => (
                <Reveal key={e.id} delay={i * 0.08}>
                  <li className="rounded-2xl border p-5">
                    <p className="text-xs text-muted-foreground">{e.period}</p>
                    <p className="mt-1 font-bold">{e.role}</p>
                    <p className="text-sm text-fuchsia-600 dark:text-fuchsia-400">{e.company}</p>
                    <p className="mt-2 text-sm text-muted-foreground">{e.headline}</p>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
          <div>
            <h2 className={cn(display.className, 'text-3xl font-extrabold')}>Recognition</h2>
            <ul className="mt-8 grid grid-cols-2 gap-3">
              {d.awards.map((a, i) => (
                <Reveal key={`${a.title}-${a.event}`} delay={i * 0.05}>
                  <li className="h-full rounded-2xl border p-4">
                    <p className={cn(display.className, 'font-extrabold')}>{a.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{a.event}</p>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* CTA */}
      <section className="relative isolate overflow-hidden bg-[#0b0614] py-28 text-center text-white">
        <Aurora />
        <Container className="relative">
          <h2
            className={cn(display.className, 'text-4xl font-extrabold tracking-tight sm:text-6xl')}
          >
            Ready when you are.
          </h2>
          <p className="mt-4 text-white/65">
            Confirmation right away. A personal reply within 1–2 business days.
          </p>
          <div className="mt-10">
            <Magnetic>
              <Link
                href="/contact"
                className={cn(
                  'inline-flex h-14 items-center gap-2 rounded-full px-9 text-lg font-bold text-black',
                  GRADIENT,
                )}
              >
                Get in touch <ArrowRight className="size-5" />
              </Link>
            </Magnetic>
          </div>
        </Container>
      </section>
    </div>
  );
}
