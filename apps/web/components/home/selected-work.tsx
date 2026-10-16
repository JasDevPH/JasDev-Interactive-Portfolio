'use client';

import type { Project } from '@jasdev/contracts';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { motion, useMotionValue, useReducedMotion, useScroll, useTransform } from 'motion/react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { CountUp } from '@/components/motion/count-up';
import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

const GUTTER = 'px-[max(1rem,calc((100vw_-_72rem)/2_+_1.5rem))]';
const CARD = 'w-[80vw] shrink-0 sm:w-[38rem]';

/**
 * While the section is pinned, scrolling down slides the row left until the last card is in
 * view (one pixel down = one pixel sideways), then the page carries on. Reduced motion gets a
 * plain row you can swipe or shift-scroll.
 */
function PinnedRow({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLElement>(null);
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

  if (reduce) {
    return (
      <section aria-labelledby="work-heading" className="py-16">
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
      aria-labelledby="work-heading"
      className="relative"
      style={{ height: `calc(100vh + ${distance}px)` }}
    >
      <div className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden pt-16">
        {heading}
        <motion.div ref={track} style={{ x }} className={cn('mt-10 flex w-max gap-6', GUTTER)}>
          {children}
        </motion.div>
        <Container className="mt-10">
          <div className="h-1 overflow-hidden rounded-full bg-foreground/10">
            <motion.div
              className="h-full origin-left bg-primary"
              style={{ scaleX: scrollYProgress }}
            />
          </div>
        </Container>
      </div>
    </section>
  );
}

export function SelectedWork({ projects, total }: { projects: Project[]; total: number }) {
  const more = Math.max(total - projects.length, 0);
  return (
    <div className="dark bg-background text-foreground">
      <PinnedRow
        heading={
          <Container className="flex items-end justify-between gap-4">
            <h2 id="work-heading" className="font-display text-3xl font-extrabold sm:text-5xl">
              Selected work
            </h2>
            <p className="hidden font-mono text-xs text-muted-foreground sm:block">
              KEEP SCROLLING →
            </p>
          </Container>
        }
      >
        {projects.map((p) => (
          <Link
            key={p.slug}
            href={`/projects/${p.slug}`}
            className={cn('group', CARD)}
            draggable={false}
            data-testid="work-card"
          >
            <div className="relative aspect-16/10 overflow-hidden rounded-xl bg-muted">
              {p.images[0] && (
                <Image
                  src={p.images[0].src}
                  alt={p.images[0].alt}
                  fill
                  sizes="(min-width: 640px) 608px, 80vw"
                  className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                />
              )}
              <span className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <ArrowUpRight aria-hidden className="size-5" />
              </span>
            </div>
            <div className="mt-5 flex items-start justify-between gap-6">
              <div>
                <p className="font-mono text-xs text-muted-foreground uppercase">
                  {p.category} · {p.year}
                </p>
                <h3 className="mt-1 font-display text-2xl font-bold">{p.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{p.summary}</p>
              </div>
              {p.metrics[0] && (
                <div className="shrink-0 text-right">
                  <CountUp
                    value={p.metrics[0].value}
                    className="font-display text-3xl font-extrabold text-primary"
                  />
                  <p className="text-xs text-muted-foreground">{p.metrics[0].label}</p>
                </div>
              )}
            </div>
          </Link>
        ))}

        <Link
          href="/projects"
          className={cn('group', CARD)}
          draggable={false}
          data-testid="view-more-projects"
        >
          <div className="relative flex aspect-16/10 flex-col justify-between overflow-hidden rounded-xl bg-primary p-8 text-primary-foreground sm:p-10">
            <div
              aria-hidden
              className="absolute -right-24 -bottom-24 size-80 rounded-full bg-white/20 blur-2xl transition-transform duration-700 group-hover:scale-125"
            />
            <span className="relative font-mono text-xs opacity-80">THE FULL ARCHIVE</span>
            <div className="relative flex items-end justify-between gap-6">
              <p className="font-display text-6xl leading-none font-extrabold sm:text-8xl">
                +{more}
                <span className="mt-3 block text-lg font-semibold sm:text-2xl">
                  {more === 1 ? 'more project' : 'more projects'}
                </span>
              </p>
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-background text-foreground transition-transform duration-300 group-hover:translate-x-1 group-hover:-rotate-45 sm:size-20">
                <ArrowRight aria-hidden className="size-7" />
              </span>
            </div>
          </div>
          <div className="mt-5">
            <h3 className="font-display text-2xl font-bold">View all projects</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Enterprise systems, client sites and AI tools, filterable by stack.
            </p>
          </div>
        </Link>
      </PinnedRow>
    </div>
  );
}
