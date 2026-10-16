'use client';

/**
 * PROTOTYPE variant D, "Constellation": full-screen dark hero where the tech stack is an
 * interactive constellation that reacts to the cursor; the portrait sits in the middle with
 * the three live backends orbiting it. Sora display type, aqua accent.
 */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { Sora } from 'next/font/google';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

import { Container } from '@/components/section';
import { cn } from '@/lib/utils';

import { CountUp, Magnetic, Reveal, Tilt } from './motion-kit';
import { INTRO, useLiveStatus, type HomeData } from './shared';

const display = Sora({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  display: 'swap',
  variable: '--font-sora',
});
export const name = 'Constellation';

const STACK = [
  'Next.js',
  'TypeScript',
  'Go',
  'Python',
  'Postgres',
  'MongoDB',
  'Redis',
  'Docker',
  'Stripe',
  'FastAPI',
  'React',
  'Tailwind',
];

/** Particle network on a canvas; labelled nodes are the stack. Static under reduced motion. */
function ConstellationCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    const mouse = { x: -9999, y: -9999 };
    type P = { x: number; y: number; vx: number; vy: number; label?: string };
    let pts: P[] = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas!.clientWidth;
      h = canvas!.clientHeight;
      canvas!.width = w * dpr;
      canvas!.height = h * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(90, Math.floor((w * h) / 16000));
      pts = Array.from({ length: n }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        ...(i < STACK.length ? { label: STACK[i] } : {}),
      }));
    }

    function frame() {
      ctx!.clearRect(0, 0, w, h);
      for (const p of pts) {
        if (!reduce) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d < 140 && d > 0) {
            p.vx += (dx / d) * 0.06;
            p.vy += (dy / d) * 0.06;
          }
          p.vx *= 0.985;
          p.vy *= 0.985;
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > w) p.vx *= -1;
          if (p.y < 0 || p.y > h) p.vy *= -1;
        }
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j]!;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 130) {
            ctx!.strokeStyle = `rgba(94,234,212,${0.18 * (1 - d / 130)})`;
            ctx!.lineWidth = 1;
            ctx!.beginPath();
            ctx!.moveTo(a.x, a.y);
            ctx!.lineTo(b.x, b.y);
            ctx!.stroke();
          }
        }
        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (md < 180) {
          ctx!.strokeStyle = `rgba(94,234,212,${0.5 * (1 - md / 180)})`;
          ctx!.beginPath();
          ctx!.moveTo(a.x, a.y);
          ctx!.lineTo(mouse.x, mouse.y);
          ctx!.stroke();
        }
        ctx!.fillStyle = a.label ? 'rgba(153,246,228,0.95)' : 'rgba(255,255,255,0.45)';
        ctx!.beginPath();
        ctx!.arc(a.x, a.y, a.label ? 2.6 : 1.4, 0, Math.PI * 2);
        ctx!.fill();
        if (a.label) {
          ctx!.font = '11px ui-monospace, monospace';
          ctx!.fillStyle = 'rgba(204,251,241,0.7)';
          ctx!.fillText(a.label, a.x + 6, a.y - 6);
        }
      }
      if (!reduce && visible) raf = requestAnimationFrame(frame);
    }

    resize();
    frame();
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };
    // Stop drawing while the hero is off screen.
    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible && !reduce) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(canvas);
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove);
    canvas.parentElement?.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
  }, [reduce]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />;
}

export function VariantD(d: HomeData) {
  const { services, allUp } = useLiveStatus();
  const reduce = useReducedMotion();
  const timeline = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: timeline, offset: ['start 75%', 'end 60%'] });
  const fill = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <div className={display.variable}>
      {/* Hero */}
      <section className="relative isolate flex min-h-[calc(100svh-4rem)] items-center overflow-hidden bg-[#05080d] text-white">
        <ConstellationCanvas />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,#05080d_80%)]"
        />
        <Container className="relative flex flex-col items-center py-20 text-center">
          {/* Portrait with orbiting live services */}
          <div className="relative grid size-56 place-items-center sm:size-64">
            <div className="absolute inset-0 rounded-full bg-teal-400/20 blur-3xl" />
            <div className="absolute inset-3 rounded-full border border-teal-300/30" />
            <motion.div
              className="absolute inset-0"
              animate={reduce ? {} : { rotate: 360 }}
              transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
            >
              {(services ?? []).map((s, i) => {
                const angle = (i / 3) * Math.PI * 2 - Math.PI / 2;
                return (
                  <motion.span
                    key={s.id}
                    className="absolute top-1/2 left-1/2 rounded-full border border-white/15 bg-black/70 px-2.5 py-1 font-mono text-[10px] whitespace-nowrap backdrop-blur"
                    style={{
                      x: `calc(${Math.cos(angle) * 140}px - 50%)`,
                      y: `calc(${Math.sin(angle) * 140}px - 50%)`,
                    }}
                    animate={reduce ? {} : { rotate: -360 }}
                    transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
                  >
                    <span
                      className={cn(
                        'mr-1.5 inline-block size-1.5 rounded-full',
                        s.ok ? 'bg-teal-300' : 'bg-red-400',
                      )}
                    />
                    {s.lang} · {s.ms !== null ? `${s.ms}ms` : 'down'}
                  </motion.span>
                );
              })}
            </motion.div>
            <Image
              src={d.photo}
              alt={`Portrait of ${d.name}`}
              width={800}
              height={1000}
              priority
              sizes="208px"
              className="relative size-44 rounded-full border-2 border-teal-300/60 object-cover object-top shadow-[0_0_60px_-10px] shadow-teal-400/60 sm:size-52"
            />
          </div>

          <p className="mt-10 font-mono text-xs text-teal-200/80">
            {services
              ? allUp
                ? '● all three backends live right now'
                : '● some backends degraded'
              : '○ connecting…'}
          </p>
          <h1
            className="mt-4 max-w-4xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl"
            style={{ fontFamily: 'var(--font-sora)' }}
          >
            I build{' '}
            <span className="bg-gradient-to-r from-teal-200 via-cyan-300 to-sky-400 bg-clip-text text-transparent">
              production-grade
            </span>{' '}
            web platforms, from requirements to deployment.
          </h1>
          <p className="mt-6 max-w-2xl text-white/65 text-pretty">{INTRO}</p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Magnetic>
              <Link
                href="/contact"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-teal-300 px-7 font-semibold text-black shadow-[0_0_40px_-8px] shadow-teal-300"
              >
                Have a project? Let&apos;s scope it <ArrowRight className="size-4" />
              </Link>
            </Magnetic>
            <Magnetic>
              <Link
                href="/projects"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-white/5 px-7 font-semibold backdrop-blur hover:bg-white/10"
              >
                Hiring? See how I engineer
              </Link>
            </Magnetic>
          </div>
          <p className="mt-14 text-xs text-white/40">Move your cursor: that&apos;s my stack.</p>
        </Container>
      </section>

      {/* Selected work: tilt cards */}
      <section className="py-24">
        <Container>
          <Reveal>
            <h2
              className="text-4xl font-bold tracking-tight sm:text-5xl"
              style={{ fontFamily: 'var(--font-sora)' }}
            >
              Selected work
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {d.featured.map((p, i) => (
              <Reveal key={p.slug} delay={i * 0.1}>
                <Tilt className="h-full">
                  <Link
                    href={`/projects/${p.slug}`}
                    className="group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-[0_0_50px_-15px] hover:shadow-teal-400/60"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-muted [transform:translateZ(30px)]">
                      {p.images[0] && (
                        <Image
                          src={p.images[0].src}
                          alt={p.images[0].alt}
                          fill
                          sizes="(min-width: 1024px) 380px, 100vw"
                          className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                        />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <p className="font-mono text-xs text-muted-foreground">
                        {p.category} · {p.year}
                      </p>
                      <h3
                        className="mt-1 text-xl font-semibold"
                        style={{ fontFamily: 'var(--font-sora)' }}
                      >
                        {p.title}
                      </h3>
                      <p className="mt-2 flex-1 text-sm text-muted-foreground line-clamp-3">
                        {p.summary}
                      </p>
                      <div className="mt-5 flex gap-6">
                        {p.metrics.slice(0, 2).map((m) => (
                          <div key={m.label}>
                            <CountUp
                              value={m.value}
                              className="text-2xl font-bold text-teal-500 dark:text-teal-300"
                            />
                            <p className="text-xs text-muted-foreground">{m.label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Link>
                </Tilt>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* Lab teaser */}
      <section className="relative overflow-hidden border-y bg-[#05080d] py-24 text-white">
        <div
          aria-hidden
          className="absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-teal-500/15 blur-3xl"
        />
        <Container className="relative text-center">
          <Reveal>
            <h2
              className="text-4xl font-bold tracking-tight sm:text-5xl"
              style={{ fontFamily: 'var(--font-sora)' }}
            >
              Don&apos;t take my word for it. <span className="text-teal-300">Run it.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-white/60">
              Seven live demos call deployed backends, with every request shown in a console.
            </p>
          </Reveal>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {d.skills.map((s, i) => (
              <Reveal key={s.id} delay={i * 0.05}>
                <Link
                  href={s.href}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm backdrop-blur transition-all hover:-translate-y-0.5 hover:border-teal-300/60 hover:shadow-[0_0_30px_-8px] hover:shadow-teal-300"
                >
                  {s.title} <ArrowUpRight className="size-3.5 text-teal-300" />
                </Link>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* How I work: scroll-filled timeline */}
      <section className="py-24">
        <Container>
          <h2
            className="text-4xl font-bold tracking-tight sm:text-5xl"
            style={{ fontFamily: 'var(--font-sora)' }}
          >
            How I work
          </h2>
          <ol
            ref={timeline}
            className="relative mt-12 ml-3 space-y-10 border-l border-border pl-10"
          >
            <motion.span
              aria-hidden
              className="absolute top-0 -left-px h-full w-0.5 origin-top bg-gradient-to-b from-teal-300 to-sky-500"
              style={{ scaleY: reduce ? 1 : fill }}
            />
            {d.stages.map((s, i) => (
              <li key={s.id} className="relative">
                <span className="absolute top-0.5 -left-[3.15rem] grid size-6 place-items-center rounded-full border bg-background font-mono text-[10px]">
                  {i + 1}
                </span>
                <Reveal>
                  <h3 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-sora)' }}>
                    {s.title}
                  </h3>
                  <p className="mt-1 max-w-2xl text-muted-foreground">{s.summary}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Experience + awards */}
      <section className="border-t py-24">
        <Container className="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-3xl font-bold" style={{ fontFamily: 'var(--font-sora)' }}>
              Experience
            </h2>
            <ul className="mt-8 space-y-6">
              {d.experience.map((e) => (
                <Reveal key={e.id}>
                  <li>
                    <p className="font-mono text-xs text-muted-foreground">{e.period}</p>
                    <p className="font-semibold">
                      {e.role} ·{' '}
                      <span className="text-teal-600 dark:text-teal-300">{e.company}</span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{e.headline}</p>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-3xl font-bold" style={{ fontFamily: 'var(--font-sora)' }}>
              Recognition
            </h2>
            <ul className="mt-8 grid gap-3">
              {d.awards.map((a, i) => (
                <Reveal key={`${a.title}-${a.event}`} delay={i * 0.05}>
                  <li className="rounded-xl border p-4">
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-sm text-muted-foreground">{a.event}</p>
                  </li>
                </Reveal>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-[#05080d] py-28 text-center text-white">
        <div
          aria-hidden
          className="absolute inset-x-0 -bottom-48 mx-auto size-[40rem] rounded-full bg-teal-400/20 blur-3xl"
        />
        <Container className="relative">
          <h2
            className="text-4xl font-bold tracking-tight sm:text-6xl"
            style={{ fontFamily: 'var(--font-sora)' }}
          >
            Let&apos;s build something that lasts.
          </h2>
          <p className="mt-4 text-white/60">
            Confirmation right away. A personal reply within 1–2 business days.
          </p>
          <div className="mt-10">
            <Magnetic>
              <Link
                href="/contact"
                className="inline-flex h-14 items-center gap-2 rounded-full bg-teal-300 px-9 text-lg font-semibold text-black shadow-[0_0_50px_-8px] shadow-teal-300"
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
