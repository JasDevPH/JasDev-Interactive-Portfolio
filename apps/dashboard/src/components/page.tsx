import type { ReactNode } from 'react';

import { ApiRequestError } from '@/lib/auth';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {actions}
    </div>
  );
}

export function QueryError({ error }: { error: unknown }) {
  const text =
    error instanceof ApiRequestError
      ? `${error.message} (${error.code})`
      : 'The service could not be reached.';
  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
    >
      {text}
    </p>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="py-10 text-center text-sm text-muted-foreground">
      Loading {label}…
    </p>
  );
}
