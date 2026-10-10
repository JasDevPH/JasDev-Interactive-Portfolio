'use client';

import { motion } from 'motion/react';

export type Lane = {
  id: string;
  label: string;
  sublabel: string;
  /** Server-measured compute time in ms; null = not run yet / failed. */
  value: number | null;
  /** Client round trip in ms (shown, not raced). */
  roundTrip?: number | null;
  error?: string;
};

/**
 * Animated bar race: bars grow to their share of the slowest lane, fastest gets a badge.
 * Values are in a list with text, so the result is readable without the animation.
 */
export function BarRace({ lanes }: { lanes: Lane[] }) {
  const values = lanes.map((l) => l.value).filter((v): v is number => v !== null);
  const max = values.length ? Math.max(...values, 0.001) : 1;
  const fastest = values.length ? Math.min(...values) : null;

  return (
    <ol
      aria-label="Polyglot race results (lower is faster)"
      className="flex flex-col gap-3"
      data-testid="bar-race"
    >
      {lanes.map((lane) => {
        const pct = lane.value === null ? 0 : Math.max(2, (lane.value / max) * 100);
        const isFastest = lane.value !== null && lane.value === fastest && values.length > 1;
        return (
          <li key={lane.id} data-testid={`lane-${lane.id}`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">
                {lane.label} <span className="text-xs text-muted-foreground">{lane.sublabel}</span>
                {isFastest && (
                  <span className="ml-2 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                    fastest
                  </span>
                )}
              </span>
              <span
                className="font-mono text-xs tabular-nums"
                data-testid={`lane-${lane.id}-value`}
              >
                {lane.error ? (
                  <span className="text-destructive">{lane.error}</span>
                ) : lane.value === null ? (
                  '—'
                ) : (
                  <>
                    {lane.value.toFixed(3)} ms
                    {lane.roundTrip != null && (
                      <span className="text-muted-foreground">
                        {' '}
                        · {lane.roundTrip.toFixed(0)} ms round trip
                      </span>
                    )}
                  </>
                )}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-secondary">
              <motion.div
                className="h-full rounded-full bg-primary"
                initial={false}
                animate={{ width: `${pct}%` }}
                transition={{ type: 'spring', stiffness: 120, damping: 20 }}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
