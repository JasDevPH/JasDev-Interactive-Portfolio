import {
  ClipboardList,
  Code2,
  FileText,
  FlaskConical,
  Layers,
  Network,
  Rocket,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

import type { ProcessStage } from '@/lib/site';

const icons: Record<string, LucideIcon> = {
  discovery: ClipboardList,
  planning: Layers,
  architecture: Network,
  proposal: FileText,
  development: Code2,
  testing: FlaskConical,
  security: ShieldCheck,
  deployment: Rocket,
};

/**
 * The delivery process as numbered stages: one column on phones, two rows of four on desktop,
 * read left to right. A thin connector links neighbours in a row on large screens.
 */
export function ProcessTimeline({ stages }: { stages: ProcessStage[] }) {
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stages.map((stage, i) => {
        const Icon = icons[stage.id] ?? Layers;
        const endOfRow = (i + 1) % 4 === 0 || i === stages.length - 1;
        return (
          <li key={stage.id} className="relative" data-testid="process-stage">
            {!endOfRow && (
              <span
                aria-hidden
                className="absolute top-9 -right-4 hidden h-px w-4 bg-border lg:block"
              />
            )}
            <div className="flex h-full flex-col rounded-xl border bg-card p-5 transition-colors hover:border-primary/40">
              <div className="flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Icon aria-hidden className="size-4" />
                </span>
                <span
                  aria-hidden
                  className="font-mono text-2xl font-semibold tabular-nums text-muted-foreground/40"
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-4 font-semibold tracking-tight">
                <span className="sr-only">Stage {i + 1}: </span>
                {stage.title}
              </h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground text-pretty">
                {stage.summary}
              </p>
              <ul
                className="mt-4 flex flex-wrap gap-1.5"
                aria-label={`${stage.title} deliverables`}
              >
                {stage.deliverables.map((d) => (
                  <li
                    key={d}
                    className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
                  >
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
