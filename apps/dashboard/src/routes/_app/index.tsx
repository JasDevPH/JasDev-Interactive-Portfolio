import { createFileRoute, Link } from '@tanstack/react-router';

import { HealthBoard } from '@/components/health-board';
import { Loading, PageHeader, QueryError } from '@/components/page';
import { Card, CardDescription } from '@/components/ui/card';
import { VisitCharts } from '@/components/visit-charts';
import { useOrders, useProjects, useVisitStats } from '@/lib/queries';
import { formatMoney } from '@/lib/utils';

export const Route = createFileRoute('/_app/')({ component: Overview });

function Stat({ label, value, to }: { label: string; value: string; to: '/orders' | '/projects' }) {
  return (
    <Card className="p-4">
      <CardDescription>{label}</CardDescription>
      <Link to={to} className="mt-1 block text-2xl font-semibold tabular-nums hover:text-primary">
        {value}
      </Link>
    </Card>
  );
}

function Overview() {
  const visits = useVisitStats();
  const orders = useOrders();
  const projects = useProjects();
  const paid = orders.data?.filter((o) => o.status === 'paid') ?? [];
  const revenue = paid.reduce((sum, o) => sum + o.amountCents, 0);

  return (
    <>
      <PageHeader
        title="Overview"
        description="Live health of every service, traffic and sales at a glance."
      />
      <div className="flex flex-col gap-8">
        <HealthBoard />
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="Orders"
            value={orders.data ? String(orders.data.length) : '…'}
            to="/orders"
          />
          <Stat
            label="Paid revenue (test mode)"
            value={orders.data ? formatMoney(revenue, paid[0]?.currency ?? 'usd') : '…'}
            to="/orders"
          />
          <Stat
            label="Projects"
            value={projects.data ? String(projects.data.length) : '…'}
            to="/projects"
          />
        </div>
        <section aria-labelledby="visits-title" className="flex flex-col gap-3">
          <h2 id="visits-title" className="text-base font-semibold">
            Traffic{' '}
            <span className="text-xs font-normal text-muted-foreground">from the Go engine</span>
          </h2>
          {visits.isPending ? (
            <Loading label="visit stats" />
          ) : visits.isError ? (
            <QueryError error={visits.error} />
          ) : (
            <VisitCharts stats={visits.data} />
          )}
        </section>
      </div>
    </>
  );
}
