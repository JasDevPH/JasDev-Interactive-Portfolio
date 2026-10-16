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
        <p
          aria-hidden
          className="mt-6 hidden font-display text-[10rem] leading-none font-extrabold text-brand tabular-nums lg:block"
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
              'group rounded-2xl border p-7 transition-colors duration-300',
              active === i ? 'border-foreground bg-card' : 'is-dim border-border',
            )}
          >
            <p className="font-mono text-xs text-muted-foreground lg:hidden">
              {String(i + 1).padStart(2, '0')}
            </p>
            <h3 className="font-display text-xl font-semibold transition-colors group-[.is-dim]:text-foreground/65">
              {s.title}
            </h3>
            <p className="mt-2 text-muted-foreground transition-colors group-[.is-dim]:text-muted-foreground/85">
              {s.summary}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
