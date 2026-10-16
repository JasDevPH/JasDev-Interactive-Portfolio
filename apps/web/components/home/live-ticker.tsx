'use client';

import { useLiveStatus } from '@/lib/live-status';

const STACK = ['NEXT.JS', 'TYPESCRIPT', 'GO', 'PYTHON', 'POSTGRES', 'MONGODB', 'REDIS', 'STRIPE'];

/** Scrolling strip with the live backend readings and the stack. Pauses on hover. */
export function LiveTicker() {
  const { services, allUp } = useLiveStatus();
  const items = [
    allUp === null ? 'CHECKING SYSTEMS' : allUp ? 'ALL SYSTEMS OPERATIONAL' : 'SYSTEMS DEGRADED',
    ...(services ?? []).map(
      (s) => `${s.name.toUpperCase()} (${s.lang}) ${s.ms !== null ? `${s.ms}MS` : 'DOWN'}`,
    ),
    ...STACK,
  ];
  return (
    <div className="group overflow-hidden bg-primary py-2 text-primary-foreground">
      {/* One readable copy for assistive tech; the moving strip is decorative. */}
      <p className="sr-only" role="status">
        {items.slice(0, 1 + (services?.length ?? 0)).join(', ')}
      </p>
      <div
        aria-hidden
        className="flex w-max animate-[ticker_40s_linear_infinite] gap-10 font-mono text-xs font-semibold group-hover:[animation-play-state:paused] motion-reduce:animate-none"
      >
        {[...items, ...items].map((t, i) => (
          <span key={`${t}-${i}`} className="flex items-center gap-10 whitespace-nowrap">
            {t} <span>✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}
