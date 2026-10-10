'use client';

import { Gauge, Loader2 } from 'lucide-react';
import { useState } from 'react';

import { LabPanel } from '@/components/lab/panel';
import { RateChart, type RateResult } from '@/components/lab/rate-chart';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';

const LIMIT = 20;
const BURST = 30;

export function RateLimitPanel() {
  const log = useRequestLog();
  const [results, setResults] = useState<RateResult[]>([]);
  const [running, setRunning] = useState(false);
  const last = results.at(-1);

  async function fire() {
    setRunning(true);
    setResults([]);
    // Sequential on purpose, so the chart fills in live and the window ordering is clear.
    for (let i = 0; i < BURST; i++) {
      const res = await log.send('GET', `${endpoints.gateway}/lab/rate-limit/ping`);
      const remaining = res.headers['ratelimit-remaining'];
      setResults((prev) => [
        ...prev,
        { status: res.status, remaining: remaining ? Number(remaining) : null },
      ]);
    }
    setRunning(false);
  }

  return (
    <LabPanel
      id="rate-limit"
      eyebrow="Redis · Lua · sliding window"
      title="Rate limiter"
      description={
        <p>
          Fires {BURST} requests at an endpoint allowed {LIMIT} per minute. The gateway counts them
          in a Redis sorted set with an atomic Lua script. Watch the{' '}
          <code className="font-mono">RateLimit-Remaining</code> header fall to 0 and the 429s
          begin. This demo has its own bucket, so it never blocks the other panels.
        </p>
      }
      console={<RequestConsole entries={log.entries} onClear={log.clear} />}
    >
      <div className="flex flex-col gap-4">
        <Button
          onClick={fire}
          disabled={running}
          className="self-start"
          data-testid="fire-requests"
        >
          {running ? <Loader2 aria-hidden className="animate-spin" /> : <Gauge aria-hidden />}
          {running ? `Firing… ${results.length}/${BURST}` : `Fire ${BURST} requests`}
        </Button>
        <RateChart results={results} limit={LIMIT} />
        {last && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Last response: <strong>{last.status}</strong>
            {last.remaining !== null && <> · {last.remaining} remaining in this window</>}
          </p>
        )}
      </div>
    </LabPanel>
  );
}
