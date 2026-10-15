'use client';

import { Loader2, RefreshCw, Zap } from 'lucide-react';
import { useState } from 'react';

import { LabPanel } from '@/components/lab/panel';
import { RequestConsole } from '@/components/lab/request-console';
import { useRequestLog } from '@/components/lab/use-request-log';
import { Button } from '@/components/ui/button';
import { endpoints } from '@/lib/lab/endpoints';
import { cn } from '@/lib/utils';

type Shot = { cache: string; roundTrip: number; server: string | undefined };

const SLUG = 'cortex-path';

export function CachePanel() {
  const log = useRequestLog();
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState<'fetch' | 'invalidate' | null>(null);
  const [notice, setNotice] = useState('');

  async function fetchTwice() {
    setBusy('fetch');
    setNotice('');
    const out: Shot[] = [];
    for (let i = 0; i < 2; i++) {
      const res = await log.send('GET', `${endpoints.catalog}/projects/${SLUG}`);
      out.push({
        cache: res.headers['x-cache'] ?? (res.status ? '—' : 'ERR'),
        roundTrip: res.ms,
        server: res.headers['x-response-time'],
      });
    }
    setShots(out);
    setBusy(null);
  }

  async function invalidate() {
    setBusy('invalidate');
    const res = await log.send('POST', `${endpoints.gateway}/lab/cache/invalidate`);
    setNotice(
      res.ok
        ? 'Cache invalidated. The next read will be a MISS.'
        : 'Invalidation failed (see console).',
    );
    setShots([]);
    setBusy(null);
  }

  return (
    <LabPanel
      id="cache"
      eyebrow="Redis · cache-aside · FastAPI + MongoDB"
      title="Cache: MISS vs HIT"
      description={
        <p>
          Fetches the same project twice from the catalog service. The first read goes to MongoDB
          and fills Redis (<code className="font-mono">X-Cache: MISS</code>); the second is served
          from Redis (<code className="font-mono">HIT</code>). Invalidate goes through the gateway,
          which holds the catalog&apos;s service key.
        </p>
      }
      console={<RequestConsole entries={log.entries} onClear={log.clear} />}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-3">
          <Button onClick={fetchTwice} disabled={busy !== null} data-testid="fetch-twice">
            {busy === 'fetch' ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <Zap aria-hidden />
            )}
            Fetch project twice
          </Button>
          <Button
            variant="outline"
            onClick={invalidate}
            disabled={busy !== null}
            data-testid="invalidate-cache"
          >
            {busy === 'invalidate' ? (
              <Loader2 aria-hidden className="animate-spin" />
            ) : (
              <RefreshCw aria-hidden />
            )}
            Invalidate cache
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((i) => {
            const shot = shots[i];
            const hit = shot?.cache === 'HIT';
            return (
              <div
                key={i}
                className={cn(
                  'rounded-xl border p-4',
                  hit ? 'border-success/40 bg-success/5' : 'bg-background',
                )}
                data-testid={`cache-shot-${i}`}
              >
                <p className="text-xs text-muted-foreground">Request {i + 1}</p>
                <p
                  className={cn('mt-1 font-mono text-2xl font-semibold', hit ? 'text-success' : '')}
                >
                  {shot ? shot.cache : '—'}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {shot ? (
                    <>
                      server {shot.server ?? '?'} · round trip {shot.roundTrip.toFixed(0)} ms
                    </>
                  ) : (
                    'not fetched yet'
                  )}
                </p>
              </div>
            );
          })}
        </div>
        {notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
      </div>
    </LabPanel>
  );
}
