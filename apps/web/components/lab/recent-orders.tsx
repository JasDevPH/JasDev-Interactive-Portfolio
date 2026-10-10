import type { PublicOrder } from '@jasdev/contracts';

const money = (cents: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(
    cents / 100,
  );

export function RecentOrders({ orders }: { orders: PublicOrder[] | null }) {
  if (!orders) return <p className="text-sm text-muted-foreground">Loading recent orders…</p>;
  if (orders.length === 0)
    return <p className="text-sm text-muted-foreground">No orders yet. Be the first!</p>;
  return (
    <ul className="divide-y rounded-xl border bg-background text-sm" data-testid="recent-orders">
      {orders.map((o, i) => (
        <li
          key={`${o.createdAt}-${i}`}
          className="flex items-center justify-between gap-3 px-4 py-2"
        >
          <span className="capitalize">{o.tier}</span>
          <span className="font-mono tabular-nums">{money(o.amountCents, o.currency)}</span>
          <span className={o.status === 'paid' ? 'text-success' : 'text-destructive'}>
            {o.status}
          </span>
          <time className="text-xs text-muted-foreground" dateTime={o.createdAt}>
            {new Date(o.createdAt).toLocaleString()}
          </time>
        </li>
      ))}
    </ul>
  );
}
