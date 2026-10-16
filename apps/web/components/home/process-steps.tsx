'use client';

import { useEffect, useRef, useState } from 'react';

import type { ProcessStage } from '@/lib/site';
import { cn } from '@/lib/utils';

/**
 * The delivery process: a big sticky step number on the left follows whichever stage is in
 * the middle of the screen. Every stage is fully readable without scrolling effects.
 */
export function ProcessSteps({ stages }: { stages: ProcessStage[] }) {
  const list = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const items = list.current?.querySelectorAll<HTMLElement>('[data-stage]');
    if (!items?.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number(e.target.getAttribute('data-stage')));
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr]">
      <div className="lg:sticky lg:top-24 lg:h-fit">
        <h2 id="process-heading" className="font-display text-3xl font-extrabold sm:text-5xl">
          How I work
        </h2>
        <p className="mt-3 text-muted-foreground">
          Eight stages, from the first conversation to a monitored release.
        </p>
        <p
          aria-hidden
          className="mt-6 hidden font-display text-[10rem] leading-none font-extrabold text-primary tabular-nums lg:block"
        >
          {String(active + 1).padStart(2, '0')}
        </p>
        <p aria-hidden className="hidden font-mono text-xs text-muted-foreground lg:block">
          OF {String(stages.length).padStart(2, '0')}
        </p>
      </div>
      <ol ref={list} className="space-y-4">
        {stages.map((s, i) => (
          <li
            key={s.id}
            data-stage={i}
            data-testid="process-stage"
            className={cn(
              'rounded-2xl border p-6 transition-[opacity,border-color,background-color] duration-300 sm:p-7',
              active === i ? 'border-foreground/60 bg-card' : 'lg:opacity-60',
            )}
          >
            <p className="font-mono text-xs text-muted-foreground">
              STAGE {String(i + 1).padStart(2, '0')}
            </p>
            <h3 className="mt-1 font-display text-xl font-bold">{s.title}</h3>
            <p className="mt-2 text-muted-foreground">{s.summary}</p>
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`${s.title} deliverables`}>
              {s.deliverables.map((d) => (
                <li
                  key={d}
                  className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
                >
                  {d}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
