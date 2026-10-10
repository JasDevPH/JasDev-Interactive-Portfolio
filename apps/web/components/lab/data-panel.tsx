'use client';

import { LabDataCounts } from '@jasdev/contracts';
import { Database, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { LabPanel } from '@/components/lab/panel';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';

type Counts = ReturnType<typeof LabDataCounts.parse>;

const fmt = (v: number | null | undefined) =>
  v === null || v === undefined ? 'n/a' : v.toLocaleString();

export function DataPanel() {
  const log = useRequestLog();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loading, setLoading] = useState(false);
  const { send } = log;

  const load = useCallback(async () => {
    setLoading(true);
    const res = await send('GET', `${endpoints.gateway}/lab/data/counts`);
    const parsed = LabDataCounts.safeParse(res.body);
    setCounts(parsed.success ? parsed.data : null);
    setLoading(false);
  }, [send]);

  useEffect(() => {
    // Fetch once when the panel mounts (an external system, so an effect is appropriate).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const stores = [
    {
      name: 'PostgreSQL',
      where: 'Neon in production',
      role: 'Relational data with integrity constraints',
      rows: [
        ['Users', counts?.postgres.users],
        ['Orders', counts?.postgres.orders],
        ['Stripe events', counts?.postgres.stripeEvents],
        ['Visits', counts?.postgres.visits],
        ['Contact messages', counts?.postgres.contactMessages],
      ],
    },
    {
      name: 'MongoDB',
      where: 'Atlas in production',
      role: 'Flexible project documents with text search',
      rows: [['Projects', counts?.mongo.projects]],
    },
    {
      name: 'Redis',
      where: 'Upstash in production',
      role: 'Cache entries, rate-limit windows, locks',
      rows: [['Keys', counts?.redis.keys]],
    },
  ] as const;

  return (
    <LabPanel
      id="data"
      eyebrow="Postgres · MongoDB · Redis"
      title="Data stores"
      description={<p>Each store holds what it is best at. Counts are live from each database.</p>}
      console={<RequestConsole entries={log.entries} onClear={log.clear} />}
    >
      <div className="flex flex-col gap-4">
        <ul className="grid gap-3">
          {stores.map((s) => (
            <li
              key={s.name}
              className="rounded-xl border bg-background p-4"
              data-testid={`store-${s.name}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 font-semibold">
                    <Database aria-hidden className="size-4 text-primary" /> {s.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.role} · {s.where}
                  </p>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                {s.rows.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-2">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-mono tabular-nums">{fmt(value)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        <Button
          variant="outline"
          onClick={load}
          disabled={loading}
          className="self-start"
          data-testid="refresh-counts"
        >
          {loading ? <Loader2 aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />}
          Refresh counts
        </Button>
      </div>
    </LabPanel>
  );
}
