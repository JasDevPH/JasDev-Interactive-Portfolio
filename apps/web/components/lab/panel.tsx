import type { ReactNode } from 'react';

import { labNumber } from '@/lib/lab/sections';

/** Header shared by every Lab section: number, stack line, title and explanation. */
export function LabHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: ReactNode;
}) {
  return (
    <>
      <p className="font-mono text-xs text-muted-foreground uppercase">
        <span className="text-primary">{labNumber(id)}</span> · {eyebrow}
      </p>
      <h2
        id={`${id}-title`}
        className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl"
      >
        {title}
      </h2>
      <div className="mt-3 max-w-3xl text-sm text-muted-foreground text-pretty">{description}</div>
    </>
  );
}

/** Shared frame for every Lab demo: heading, explanation, controls/visual, then the console. */
export function LabPanel({
  id,
  eyebrow,
  title,
  description,
  children,
  console,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
  console: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-32 rounded-3xl border bg-card p-5 sm:p-8"
      data-testid={`panel-${id}`}
    >
      <LabHeading id={id} eyebrow={eyebrow} title={title} description={description} />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">{children}</div>
        <div className="min-w-0">{console}</div>
      </div>
    </section>
  );
}
