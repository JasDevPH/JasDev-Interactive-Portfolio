'use client';

import { useLiveStatus } from '@/lib/live-status';
import { cn } from '@/lib/utils';

/** "All systems operational" with a live dot, fed by /api/status (same data as the home ticker). */
export function StatusDot({ className }: { className?: string }) {
  const { services, allUp } = useLiveStatus();
  const down = services?.filter((s) => !s.ok).map((s) => s.name) ?? [];
  const label =
    allUp === null
      ? 'Checking systems…'
      : allUp
        ? 'All systems operational'
        : `Degraded: ${down.join(', ')}`;
  return (
    <p className={cn('flex items-center gap-2 text-sm', className)} role="status">
      <span className="relative flex size-2">
        {allUp && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
        )}
        <span
          className={cn(
            'relative inline-flex size-2 rounded-full',
            allUp === null ? 'bg-muted-foreground' : allUp ? 'bg-success' : 'bg-destructive',
          )}
        />
      </span>
      {label}
    </p>
  );
}
