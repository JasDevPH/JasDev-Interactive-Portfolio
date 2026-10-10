export type RateResult = { status: number; remaining: number | null };

/**
 * One bar per request, in order: green = 200, amber = 429. Bar height shows the remaining
 * quota reported by RateLimit-Remaining at that moment. Pure SVG, no chart library.
 */
export function RateChart({ results, limit }: { results: RateResult[]; limit: number }) {
  const ok = results.filter((r) => r.status === 200).length;
  const limited = results.filter((r) => r.status === 429).length;
  const width = Math.max(results.length, 1) * 14;
  const height = 120;
  const label = `${results.length} requests: ${ok} allowed (200), ${limited} rate limited (429)`;

  return (
    <figure className="rounded-xl border bg-background p-4">
      <div className="flex flex-wrap gap-4 text-xs">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-success" /> 200 OK
          <strong className="tabular-nums" data-testid="count-200">
            {ok}
          </strong>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-amber-500" /> 429 Too Many
          <strong className="tabular-nums" data-testid="count-429">
            {limited}
          </strong>
        </span>
      </div>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="mt-3 h-32 w-full"
        data-testid="rate-chart"
      >
        {results.map((r, i) => {
          const frac =
            r.status === 200 ? Math.max(0.12, (r.remaining ?? 0) / Math.max(limit, 1)) : 0.12;
          const h = Math.round(frac * (height - 8)) + 8;
          return (
            <rect
              key={i}
              x={i * 14 + 2}
              y={height - h}
              width={10}
              height={h}
              rx={2}
              className={r.status === 200 ? 'fill-success' : 'fill-amber-500'}
              data-status={r.status}
            />
          );
        })}
      </svg>
      <figcaption className="mt-2 text-xs text-muted-foreground">
        Bar height = <code>RateLimit-Remaining</code> after each request. {label}.
      </figcaption>
    </figure>
  );
}
