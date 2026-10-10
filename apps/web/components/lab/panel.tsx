import type { ReactNode } from 'react';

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
      className="scroll-mt-24 rounded-2xl border bg-card p-5 shadow-xs sm:p-7"
      data-testid={`panel-${id}`}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-primary">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
        {title}
      </h2>
      <div className="mt-2 max-w-3xl text-sm text-muted-foreground">{description}</div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">{children}</div>
        <div className="min-w-0">{console}</div>
      </div>
    </section>
  );
}
