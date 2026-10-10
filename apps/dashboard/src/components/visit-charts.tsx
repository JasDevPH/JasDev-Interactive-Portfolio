import type { VisitStats } from '@jasdev/contracts';

import { Card, CardDescription, CardTitle } from '@/components/ui/card';

const W = 600;
const H = 160;
const PAD = { top: 8, right: 4, bottom: 22, left: 28 };

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Daily visits as an SVG column chart, with a screen-reader table of the same data. */
export function DailyVisitsChart({ byDay }: { byDay: VisitStats['byDay'] }) {
  const max = Math.max(1, ...byDay.map((d) => d.count));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const step = innerW / Math.max(1, byDay.length);
  const barW = Math.max(2, step * 0.7);
  const ticks = [0, Math.ceil(max / 2), max];
  const labelEvery = Math.ceil(byDay.length / 6);

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Visits per day for the last ${byDay.length} days, peak ${max}`}
      >
        {ticks.map((t) => {
          const y = PAD.top + innerH - (t / max) * innerH;
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="stroke-border" />
              <text
                x={PAD.left - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[10px]"
              >
                {t}
              </text>
            </g>
          );
        })}
        {byDay.map((d, i) => {
          const h = (d.count / max) * innerH;
          const x = PAD.left + i * step + (step - barW) / 2;
          return (
            <g key={d.date}>
              <rect
                x={x}
                y={PAD.top + innerH - h}
                width={barW}
                height={Math.max(h, d.count > 0 ? 1 : 0)}
                rx={1.5}
                className="fill-primary"
              >
                <title>{`${shortDate(d.date)}: ${d.count}`}</title>
              </rect>
              {i % labelEvery === 0 && (
                <text
                  x={x + barW / 2}
                  y={H - 6}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {shortDate(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {/* Tables ignore the 1px sr-only box, so the wrapper is what hides it. */}
      <div className="sr-only">
        <table>
          <caption>Visits per day</caption>
          <tbody>
            {byDay.map((d) => (
              <tr key={d.date}>
                <th scope="row">{d.date}</th>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export function TopPaths({ topPaths }: { topPaths: VisitStats['topPaths'] }) {
  const max = Math.max(1, ...topPaths.map((p) => p.count));
  if (topPaths.length === 0) return <p className="text-sm text-muted-foreground">No visits yet.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {topPaths.map((p) => (
        <li key={p.path} className="text-sm">
          <div className="flex justify-between gap-2">
            <code className="truncate font-mono text-xs">{p.path}</code>
            <span className="tabular-nums text-muted-foreground">{p.count}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(p.count / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Stat tiles + charts for the engine's aggregated visits (Go + Postgres + Redis cache). */
export function VisitCharts({ stats }: { stats: VisitStats }) {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <CardTitle>Visits</CardTitle>
          <dl className="flex gap-6 text-sm">
            <div>
              <dt className="text-muted-foreground">Total</dt>
              <dd className="text-xl font-semibold tabular-nums" data-testid="visits-total">
                {stats.total}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last 24h</dt>
              <dd className="text-xl font-semibold tabular-nums">{stats.last24h}</dd>
            </div>
          </dl>
        </div>
        <div className="mt-3">
          <DailyVisitsChart byDay={stats.byDay} />
        </div>
      </Card>
      <Card>
        <CardTitle>Top pages</CardTitle>
        <CardDescription className="mb-3">Most visited paths</CardDescription>
        <TopPaths topPaths={stats.topPaths} />
      </Card>
    </div>
  );
}
