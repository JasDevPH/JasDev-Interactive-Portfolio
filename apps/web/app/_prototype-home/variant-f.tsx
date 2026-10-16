'use client';

/**
 * PROTOTYPE variant F, "Kinetic": Unbounded display type, bright blue on near-black, a live
 * ticker, a headline whose noun keeps changing, a custom cursor, a horizontal case-study
 * carousel, hover-expanding Lab rows and a sticky step counter for the process.
 */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { Unbounded } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

import { CountUp, Magnetic, Reveal } from './motion-kit';
import { INTRO, useLiveStatus, type HomeData } from './shared';

const display = Unbounded({ subsets: ['latin'], weight: ['400', '600', '800'], display: 'swap' });
export const name = 'Kinetic';

const BLUE = 'text-[#1f7bff]';
const NOUNS = ['web platforms', 'payment flows', 'secure APIs', 'AI features', 'dashboards'];

function CyclingWord() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setI((n) => (n + 1) % NOUNS.length), 2200);
    return () => clearInterval(id);
  }, [reduce]);
  return (
    <span className="relative inline-grid overflow-hidden align-bottom">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={NOUNS[i]}
          className={cn('col-start-1 row-start-1 whitespace-nowrap', BLUE)}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {NOUNS[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Lime dot that trails the pointer inside the variant (mouse only, not touch). */
function Cursor({ area }: { area: React.RefObject<HTMLDivElement | null> }) {
  const reduce = useReducedMotion();
  const x = useSpring(-100, { stiffness: 500, damping: 40 });
  const y = useSpring(-100, { stiffness: 500, damping: 40 });
  const [big, setBig] = useState(false);
  useEffect(() => {
    const el = area.current;
    if (!el || reduce || !window.matchMedia('(pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      x.set(e.clientX);
      y.set(e.clientY);
      setBig(Boolean((e.target as HTMLElement).closest('a, button')));
    };
    const leave = () => {
      x.set(-100);
      y.set(-100);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [area, reduce, x, y]);
  if (reduce) return null;
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-[90] rounded-full bg-[#1f7bff]/80 ring-2 ring-white/30"
      style={{ x, y, translateX: '-50%', translateY: '-50%' }}
      animate={{ width: big ? 56 : 14, height: big ? 56 : 14 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
    />
  );
}

const GUTTER = 'px-[max(1rem,calc((100vw_-_72rem)/2_+_1.5rem))]';

/**
 * Pinned section: while it is on screen, scrolling down slides the track left until the last
 * card is in view, then the page carries on. The scroll distance equals the hidden width, so
 * one pixel down moves the cards one pixel sideways. Reduced motion: a plain swipeable row.
 */
function ScrollCarousel({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);
  const dist = useMotionValue(0);
  const { scrollYProgress } = useScroll({ target: wrap, offset: ['start start', 'end end'] });
  const x = useTransform([scrollYProgress, dist], ([p, d]) => -(p as number) * (d as number));

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const hidden = Math.max(0, el.scrollWidth - window.innerWidth);
      setDistance(hidden);
      dist.set(hidden);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [dist]);

  const heading = (
    <Container className="flex items-end justify-between">
      <h2 className={cn(display.className, 'text-3xl font-extrabold sm:text-5xl')}>
        Selected work
      </h2>
      <p className="hidden font-mono text-xs text-white/50 sm:block">KEEP SCROLLING →</p>
    </Container>
  );

  if (reduce) {
    return (
      <section className="bg-[#0a0a0a] py-16 text-white">
        {heading}
        <div ref={track} className={cn('mt-10 flex gap-6 overflow-x-auto pb-4', GUTTER)}>
          {children}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={wrap}
      className="relative bg-[#0a0a0a] text-white"
      style={{ height: `calc(100vh + ${distance}px)` }}
    >
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden pt-16">
        {heading}
        <motion.div ref={track} style={{ x }} className={cn('mt-10 flex w-max gap-6', GUTTER)}>
          {children}
        </motion.div>
        <Container className="mt-10">
          <div className="h-1 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full origin-left bg-[#1f7bff]"
              style={{ scaleX: scrollYProgress }}
            />
          </div>
        </Container>
      </div>
    </section>
  );
}

export function VariantF(d: HomeData) {
  const { services, allUp } = useLiveStatus();
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [openLab, setOpenLab] = useState<string | null>(d.skills[0]?.id ?? null);

  // Which process stage is in the middle of the screen drives the big sticky counter.
  useEffect(() => {
    const items = root.current?.querySelectorAll<HTMLElement>('[data-stage]');
    if (!items?.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) setStep(Number(e.target.getAttribute('data-stage')));
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const ticker = [
    allUp ? 'ALL SYSTEMS OPERATIONAL' : 'CHECKING SYSTEMS',
    ...(services ?? []).map(
      (s) => `${s.name.toUpperCase()} (${s.lang}) ${s.ms !== null ? `${s.ms}MS` : 'DOWN'}`,
    ),
    'NEXT.JS',
    'GO',
    'PYTHON',
    'POSTGRES',
    'MONGODB',
    'REDIS',
    'STRIPE',
  ];

  return (
    <div ref={root} className="lg:cursor-none [&_a]:lg:cursor-none">
      <Cursor area={root} />

      {/* Live ticker */}
      <div className="overflow-hidden border-b border-white/10 bg-[#1f7bff] py-2 text-white">
        <div className="flex w-max gap-10 font-mono text-xs font-semibold [animation:prototype-ticker_40s_linear_infinite] motion-reduce:[animation:none]">
          {[...ticker, ...ticker].map((t, i) => (
            <span key={`${t}-${i}`} className="flex items-center gap-10">
              {t} <span aria-hidden>✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-[#0a0a0a] text-white">
        <div className="absolute inset-y-0 right-0 -z-10 w-full sm:w-[55%]">
          <Image
            src={d.photo}
            alt={`Portrait of ${d.name}`}
            fill
            priority
            sizes="(min-width: 640px) 55vw, 100vw"
            className="object-cover object-[50%_15%] opacity-45 grayscale sm:opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0a] via-[#0a0a0a]/60 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-transparent" />
        </div>
        <Container className="flex min-h-[calc(100svh-6.5rem)] flex-col justify-end py-16">
          <p className="font-mono text-xs text-white/60">
            {d.name.toUpperCase()} / FULL-STACK DEVELOPER / ANTIPOLO CITY, PH
          </p>
          <h1
            className={cn(
              display.className,
              'mt-6 max-w-5xl text-[1.65rem] leading-[1.1] font-extrabold tracking-tight sm:text-6xl lg:text-[4.25rem]',
            )}
          >
            I build <span className="whitespace-nowrap">production-grade</span> <CyclingWord />
            <br />
            from requirements to deployment.
          </h1>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-8">
            <p className="max-w-md text-white/65 text-pretty">{INTRO}</p>
            <div className="flex flex-wrap gap-4">
              <Magnetic>
                <Link
                  href="/projects"
                  className="grid size-32 place-items-center rounded-full border border-white/30 p-4 text-center text-sm font-semibold transition-colors hover:bg-white hover:text-black"
                >
                  Hiring?
                  <br />
                  See how I engineer
                </Link>
              </Magnetic>
              <Magnetic>
                <Link
                  href="/contact"
                  className="grid size-32 place-items-center rounded-full bg-[#1f7bff] p-4 text-center text-sm font-semibold text-white shadow-[0_0_40px_-6px] shadow-[#1f7bff]"
                >
                  Have a project?
                  <br />
                  Let&apos;s scope it
                </Link>
              </Magnetic>
            </div>
          </div>
        </Container>
      </section>

      {/* Selected work: scrolling down moves the cards sideways */}
      <ScrollCarousel>
        {d.featured.map((p) => (
          <Link
            key={p.slug}
            href={`/projects/${p.slug}`}
            className="group w-[80vw] shrink-0 sm:w-[38rem]"
            draggable={false}
          >
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-white/5">
              {p.images[0] && (
                <Image
                  src={p.images[0].src}
                  alt={p.images[0].alt}
                  fill
                  sizes="(min-width: 640px) 608px, 85vw"
                  className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                />
              )}
              <span className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-[#1f7bff] text-white opacity-0 transition-opacity group-hover:opacity-100">
                <ArrowUpRight className="size-5" />
              </span>
            </div>
            <div className="mt-5 flex items-start justify-between gap-6">
              <div>
                <h3 className={cn(display.className, 'text-2xl font-semibold')}>{p.title}</h3>
                <p className="mt-1 text-sm text-white/55 line-clamp-2">{p.summary}</p>
              </div>
              {p.metrics[0] && (
                <div className="shrink-0 text-right">
                  <CountUp
                    value={p.metrics[0].value}
                    className={cn(display.className, 'text-3xl font-extrabold', BLUE)}
                  />
                  <p className="text-xs text-white/50">{p.metrics[0].label}</p>
                </div>
              )}
            </div>
          </Link>
        ))}
        {/* End of the row: the way into the full archive */}
        <Link
          href="/projects"
          className="group w-[80vw] shrink-0 sm:w-[38rem]"
          draggable={false}
          data-testid="view-more-projects"
        >
          <div className="relative flex aspect-[16/10] flex-col justify-between overflow-hidden rounded-xl bg-[#1f7bff] p-8 text-white sm:p-10">
            <div
              aria-hidden
              className="absolute -right-24 -bottom-24 size-80 rounded-full bg-white/15 blur-2xl transition-transform duration-700 group-hover:scale-125"
            />
            <span className="relative font-mono text-xs text-white/80">THE FULL ARCHIVE</span>
            <div className="relative flex items-end justify-between gap-6">
              <p
                className={cn(
                  display.className,
                  'text-6xl leading-none font-extrabold sm:text-8xl',
                )}
              >
                +{Math.max(d.projectCount - d.featured.length, 0)}
                <span className="mt-3 block text-lg font-semibold sm:text-2xl">
                  {d.projectCount - d.featured.length === 1 ? 'more project' : 'more projects'}
                </span>
              </p>
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-[#0b5ed7] transition-transform duration-300 group-hover:translate-x-1 group-hover:-rotate-45 sm:size-20">
                <ArrowRight className="size-7" />
              </span>
            </div>
          </div>
          <div className="mt-5">
            <h3 className={cn(display.className, 'text-2xl font-semibold')}>View all projects</h3>
            <p className="mt-1 text-sm text-white/55">
              Enterprise systems, client sites and AI tools, filterable by stack.
            </p>
          </div>
        </Link>
      </ScrollCarousel>

      {/* Lab teaser: hover-expanding rows */}
      <section className="py-24">
        <Container>
          <Reveal>
            <h2 className={cn(display.className, 'text-3xl font-extrabold sm:text-5xl')}>
              Try it live<span className="text-[#1f7bff]">.</span>
            </h2>
          </Reveal>
          <ul className="mt-10 border-t">
            {d.skills.map((s, i) => {
              const open = openLab === s.id;
              return (
                <li key={s.id} className="border-b" onMouseEnter={() => setOpenLab(s.id)}>
                  <Link href={s.href} onFocus={() => setOpenLab(s.id)} className="block py-5">
                    <span className="flex items-center gap-6">
                      <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                      <span
                        className={cn(
                          display.className,
                          'flex-1 text-xl font-semibold transition-colors sm:text-3xl',
                          open && 'text-[#0b5ed7] dark:text-[#1f7bff]',
                        )}
                      >
                        {s.title}
                      </span>
                      <ArrowRight
                        className={cn('size-6 transition-transform', open && '-rotate-45')}
                      />
                    </span>
                    <motion.span
                      className="block overflow-hidden pl-12"
                      initial={false}
                      animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      <span className="block pt-3 text-muted-foreground">{s.blurb}</span>
                      <span className="mt-2 block font-mono text-xs text-muted-foreground">
                        {s.stack.join(' · ')}
                      </span>
                    </motion.span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>

      {/* How I work: sticky counter */}
      <section className="border-t py-24">
        <Container className="grid gap-10 lg:grid-cols-[22rem_1fr]">
          <div className="lg:sticky lg:top-24 lg:h-fit">
            <h2 className={cn(display.className, 'text-3xl font-extrabold sm:text-5xl')}>
              How I work
            </h2>
            <p
              className={cn(
                display.className,
                'mt-6 hidden text-[10rem] leading-none font-extrabold text-[#0b5ed7] tabular-nums lg:block dark:text-[#1f7bff]',
              )}
            >
              {String(step + 1).padStart(2, '0')}
            </p>
            <p className="hidden font-mono text-xs text-muted-foreground lg:block">OF 08</p>
          </div>
          <ol className="space-y-4">
            {d.stages.map((s, i) => (
              <li
                key={s.id}
                data-stage={i}
                className={cn(
                  'rounded-2xl border p-7 transition-colors duration-300',
                  step === i ? 'border-foreground bg-card' : 'opacity-60',
                )}
              >
                <p className="font-mono text-xs text-muted-foreground lg:hidden">0{i + 1}</p>
                <h3 className={cn(display.className, 'text-xl font-semibold')}>{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.summary}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Experience + awards */}
      <section className="border-t py-24">
        <Container>
          <h2 className={cn(display.className, 'text-3xl font-extrabold sm:text-5xl')}>
            Track record
          </h2>
          <ul className="mt-10 divide-y border-y">
            {d.experience.map((e) => (
              <li key={e.id} className="grid gap-2 py-6 md:grid-cols-[12rem_1fr_1.2fr] md:gap-8">
                <span className="font-mono text-xs text-muted-foreground">{e.period}</span>
                <span className={cn(display.className, 'font-semibold')}>
                  {e.role}
                  <span className="block text-sm font-normal text-muted-foreground">
                    {e.company}
                  </span>
                </span>
                <span className="text-sm text-muted-foreground">{e.headline}</span>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-wrap gap-3">
            {d.awards.map((a) => (
              <span key={`${a.title}-${a.event}`} className="rounded-full border px-4 py-2 text-sm">
                <span className="font-semibold">{a.title}</span> · {a.event}
              </span>
            ))}
          </div>
        </Container>
      </section>

      {/* CTA: giant marquee */}
      <section className="overflow-hidden bg-[#1f7bff] py-20 text-white">
        <div
          className={cn(
            display.className,
            'flex w-max gap-12 text-6xl font-extrabold whitespace-nowrap [animation:prototype-ticker_25s_linear_infinite] motion-reduce:[animation:none] sm:text-8xl',
          )}
        >
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i}>LET&apos;S BUILD IT ✦</span>
          ))}
        </div>
        <Container className="mt-12 flex flex-wrap items-center justify-between gap-6">
          <p className="max-w-md font-medium">
            Confirmation right away. A personal reply within 1–2 business days.
          </p>
          <Magnetic>
            <Link
              href="/contact"
              className="inline-flex h-14 items-center gap-2 rounded-full bg-white px-9 text-lg font-semibold text-[#0b5ed7]"
            >
              Get in touch <ArrowRight className="size-5" />
            </Link>
          </Magnetic>
        </Container>
      </section>
      <style>{`@keyframes prototype-ticker { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
    </div>
  );
}
