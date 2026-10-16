import { Briefcase } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { Experience } from '@/lib/profile';

/**
 * Work history as a vertical timeline. `compact` (home page) shows one line per role; the full
 * version (About) adds every point and the stack.
 */
export function ExperienceTimeline({
  items,
  compact = false,
}: {
  items: Experience[];
  compact?: boolean;
}) {
  return (
    <ol className="relative flex flex-col gap-6 border-l pl-6">
      {items.map((e) => (
        <li key={e.id} className="relative">
          <span
            aria-hidden
            className="absolute -left-[33px] top-1 grid size-4 place-items-center rounded-full border bg-background"
          >
            <span className="size-1.5 rounded-full bg-primary" />
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-display font-bold tracking-tight">{e.role}</h3>
            <Badge variant="outline">{e.type}</Badge>
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Briefcase aria-hidden className="size-3.5" />
            <span className="font-medium text-foreground">{e.company}</span>
            <span aria-hidden>·</span>
            <time>{e.period}</time>
          </p>
          {compact ? (
            <p className="mt-2 text-sm text-muted-foreground text-pretty">{e.headline}</p>
          ) : (
            <>
              <ul className="mt-3 flex flex-col gap-2.5 text-sm leading-relaxed">
                {e.points.map((pt) => (
                  <li key={pt.text} className="flex gap-3">
                    <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                    <span className="text-pretty">
                      {pt.title && <span className="font-medium">{pt.title}: </span>}
                      <span className="text-muted-foreground">{pt.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`${e.company} tech stack`}>
                {e.stack.map((s) => (
                  <li
                    key={s}
                    className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
                  >
                    {s}
                  </li>
                ))}
              </ul>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
