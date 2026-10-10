'use client';

import { Cpu, Flag, Loader2 } from 'lucide-react';
import { useId, useState } from 'react';

import { BarRace, type Lane } from '@/components/lab/bar-race';
import { LabPanel } from '@/components/lab/panel';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';

const RUNNERS = [
  {
    id: 'gateway',
    label: 'Express',
    sublabel: 'TypeScript / Node 24',
    base: () => endpoints.gateway,
  },
  { id: 'catalog', label: 'FastAPI', sublabel: 'Python 3.12', base: () => endpoints.catalog },
  { id: 'engine', label: 'Go', sublabel: 'Go 1.27', base: () => endpoints.engine },
] as const;

const N_OPTIONS = [10_000, 50_000, 100_000, 200_000];

type BenchBody = { count?: number; durationMs?: number };
type PoolBody = { durationMs?: number; throughputPerSec?: number };

export function PolyglotPanel() {
  const log = useRequestLog();
  const [n, setN] = useState(100_000);
  const [lanes, setLanes] = useState<Lane[]>(
    RUNNERS.map((r) => ({ id: r.id, label: r.label, sublabel: r.sublabel, value: null })),
  );
  const [counts, setCounts] = useState<number[]>([]);
  const [racing, setRacing] = useState(false);
  const [workers, setWorkers] = useState(4);
  const [pool, setPool] = useState<PoolBody | null>(null);
  const [pooling, setPooling] = useState(false);
  const sliderId = useId();

  async function race() {
    setRacing(true);
    setLanes((prev) => prev.map((l) => ({ ...l, value: null, roundTrip: null })));
    const results = await Promise.all(
      RUNNERS.map((r) => log.send<BenchBody>('GET', `${r.base()}/bench/primes?n=${n}`)),
    );
    setLanes(
      RUNNERS.map((r, i) => {
        const res = results[i];
        const ok = res?.ok && typeof res.body?.durationMs === 'number';
        return {
          id: r.id,
          label: r.label,
          sublabel: r.sublabel,
          value: ok ? (res.body.durationMs as number) : null,
          roundTrip: res?.ms ?? null,
          ...(ok ? {} : { error: res?.status ? `HTTP ${res.status}` : 'unreachable' }),
        };
      }),
    );
    setCounts(results.map((r) => r.body?.count ?? -1));
    setRacing(false);
  }

  async function runPool() {
    setPooling(true);
    const res = await log.send<PoolBody>(
      'GET',
      `${endpoints.engine}/bench/concurrency?workers=${workers}&jobs=400`,
    );
    setPool(res.ok ? res.body : null);
    setPooling(false);
  }

  const agree = counts.length === 3 && counts.every((c) => c >= 0 && c === counts[0]);

  return (
    <LabPanel
      id="polyglot"
      eyebrow="Express · FastAPI · Go"
      title="Polyglot race"
      description={
        <p>
          The same contract (<code className="font-mono">GET /bench/primes?n=</code>, sieve of
          Eratosthenes) in three languages, called in parallel. Bars show each service&apos;s
          self-reported compute time; all three must return the same prime count.
        </p>
      }
      console={<RequestConsole entries={log.entries} onClear={log.clear} />}
    >
      <div className="flex flex-col gap-6">
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium">Count primes up to n</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="n">
            {N_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={n === opt}
                onClick={() => setN(opt)}
                className={
                  n === opt
                    ? 'rounded-full border border-primary bg-primary px-3 py-1 font-mono text-xs text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'
                    : 'rounded-full border px-3 py-1 font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50'
                }
              >
                {opt.toLocaleString()}
              </button>
            ))}
          </div>
          <Button onClick={race} disabled={racing} className="self-start" data-testid="start-race">
            {racing ? <Loader2 aria-hidden className="animate-spin" /> : <Flag aria-hidden />}
            Start race
          </Button>
        </fieldset>

        <BarRace lanes={lanes} />
        {counts.length === 3 && (
          <p className="text-sm" role="status" data-testid="race-agreement">
            {agree ? (
              <span className="text-success">
                All three agree: {counts[0]?.toLocaleString()} primes ≤ {n.toLocaleString()}.
              </span>
            ) : (
              <span className="text-destructive">
                Results disagree or a service failed: {counts.join(' / ')}
              </span>
            )}
          </p>
        )}

        <div className="rounded-xl border bg-background p-4">
          <label
            htmlFor={sliderId}
            className="flex items-center justify-between text-sm font-medium"
          >
            <span className="flex items-center gap-2">
              <Cpu aria-hidden className="size-4 text-primary" /> Go worker pool
            </span>
            <span className="font-mono text-xs">{workers} workers</span>
          </label>
          <input
            id={sliderId}
            type="range"
            min={1}
            max={16}
            value={workers}
            onChange={(e) => setWorkers(Number(e.target.value))}
            className="mt-3 w-full accent-[var(--primary)]"
            data-testid="worker-slider"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={runPool}
              disabled={pooling}
              data-testid="run-pool"
            >
              {pooling && <Loader2 aria-hidden className="animate-spin" />}
              Run 400 jobs
            </Button>
            {pool && (
              <span className="font-mono text-xs" data-testid="pool-result">
                {pool.throughputPerSec?.toLocaleString()} jobs/s · {pool.durationMs} ms
              </span>
            )}
          </div>
        </div>
      </div>
    </LabPanel>
  );
}
