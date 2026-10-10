'use client';

import { ChevronRight, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import type { LogEntry } from '@/lib/lab/request-log';
import { cn } from '@/lib/utils';

export function statusTone(status: number): string {
  if (status === 0) return 'bg-destructive/15 text-destructive';
  if (status < 300) return 'bg-success/15 text-success';
  if (status < 400) return 'bg-accent text-accent-foreground';
  if (status === 429) return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  return 'bg-destructive/15 text-destructive';
}

function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

/**
 * Live request console: method, URL, status, latency, key headers and pretty JSON for every
 * request a Lab panel makes. Newest first; each row expands with Enter/Space.
 */
export function RequestConsole({
  entries,
  onClear,
  title = 'Request console',
}: {
  entries: LogEntry[];
  onClear?: () => void;
  title?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section
      aria-label={title}
      className="rounded-xl border bg-muted/40"
      data-testid="request-console"
    >
      <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <h4 className="font-mono text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {title} <span className="normal-case">({entries.length})</span>
        </h4>
        {onClear && entries.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear} aria-label="Clear request console">
            <Trash2 aria-hidden /> Clear
          </Button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          No requests yet. Use the controls above.
        </p>
      ) : (
        <ol className="max-h-80 divide-y overflow-y-auto font-mono text-xs" aria-live="polite">
          {entries.map((e) => {
            const expanded = open === e.id;
            return (
              <li key={e.id} data-testid="console-entry">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : e.id)}
                  className="flex w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <ChevronRight
                    aria-hidden
                    className={cn(
                      'size-3.5 shrink-0 text-muted-foreground transition-transform',
                      expanded && 'rotate-90',
                    )}
                  />
                  <span className="w-11 shrink-0 font-semibold">{e.method}</span>
                  <span
                    className={cn(
                      'w-10 shrink-0 rounded px-1.5 py-0.5 text-center font-semibold',
                      statusTone(e.status),
                    )}
                    data-testid="console-status"
                  >
                    {e.status === 0 ? 'ERR' : e.status}
                  </span>
                  <span className="min-w-0 flex-1 truncate" title={e.url}>
                    {shortUrl(e.url)}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {e.ms.toFixed(0)} ms
                  </span>
                </button>
                {expanded && (
                  <div className="space-y-2 px-4 pb-3 pl-11">
                    {e.error && <p className="text-destructive">{e.error}</p>}
                    {Object.keys(e.headers).length > 0 && (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                        {Object.entries(e.headers).map(([k, v]) => (
                          <div key={k} className="contents">
                            <dt className="text-muted-foreground">{k}</dt>
                            <dd className="break-all">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {e.body !== null && (
                      <pre className="max-h-56 overflow-auto rounded-md border bg-background p-2 text-[11px] leading-relaxed">
                        {typeof e.body === 'string' ? e.body : JSON.stringify(e.body, null, 2)}
                      </pre>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
