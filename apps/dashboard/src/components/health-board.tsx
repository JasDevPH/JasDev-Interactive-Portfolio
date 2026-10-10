import { Activity } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { SERVICES, type ServiceId } from '@/lib/config';
import { useHealth } from '@/lib/queries';

function ServiceCard({
  id,
  label,
  stack,
  intervalMs,
}: {
  id: ServiceId;
  label: string;
  stack: string;
  intervalMs: number;
}) {
  const { data, isError, isPending, dataUpdatedAt, errorUpdatedAt } = useHealth(id, intervalMs);
  const state = isPending
    ? 'checking'
    : isError
      ? 'down'
      : data.status === 'ok'
        ? 'ok'
        : 'degraded';
  const tone =
    state === 'ok'
      ? 'success'
      : state === 'checking'
        ? 'neutral'
        : state === 'down'
          ? 'danger'
          : 'warning';
  const checkedAt = Math.max(dataUpdatedAt, errorUpdatedAt);

  return (
    <Card
      aria-labelledby={`health-${id}`}
      data-testid={`health-${id}`}
      className="flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id={`health-${id}`} className="font-semibold">
            {label}
          </h3>
          <p className="text-xs text-muted-foreground">{stack}</p>
        </div>
        <Badge tone={tone} aria-live="polite">
          <span
            aria-hidden
            className={
              state === 'ok'
                ? 'size-1.5 rounded-full bg-success motion-safe:animate-pulse'
                : 'size-1.5 rounded-full bg-current'
            }
          />
          {state}
        </Badge>
      </div>
      {/* While refetching, keep the last result on screen instead of flashing "checking". */}
      {data && !isError ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${label} dependencies`}>
          {Object.entries(data.checks).map(([dep, result]) => (
            <li key={dep}>
              <Badge tone={result === 'ok' ? 'success' : 'danger'}>
                {dep}: {result}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          {isError ? 'Unreachable: no response from /ready.' : 'Waiting for the first check…'}
        </p>
      )}
      <p className="mt-auto text-xs text-muted-foreground tabular-nums">
        {data && !isError ? `${data.latencyMs} ms · HTTP ${data.httpStatus}` : '—'}
        {checkedAt > 0 && ` · checked ${new Date(checkedAt).toLocaleTimeString()}`}
      </p>
    </Card>
  );
}

/** Polls `/ready` on every service. Dependencies (Postgres, Mongo, Redis) show per service. */
export function HealthBoard({ intervalMs = 5_000 }: { intervalMs?: number }) {
  return (
    <section aria-labelledby="health-title" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Activity className="size-4 text-primary" aria-hidden />
        <h2 id="health-title" className="text-base font-semibold">
          Service health
        </h2>
        <span className="text-xs text-muted-foreground">polling every {intervalMs / 1000}s</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {SERVICES.map((s) => (
          <ServiceCard
            key={s.id}
            id={s.id}
            label={s.label}
            stack={s.stack}
            intervalMs={intervalMs}
          />
        ))}
      </div>
    </section>
  );
}
