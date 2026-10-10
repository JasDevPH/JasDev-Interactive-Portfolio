import { createFileRoute } from '@tanstack/react-router';

import { OrdersTable } from '@/components/orders-table';
import { Loading, PageHeader, QueryError } from '@/components/page';
import { useOrders } from '@/lib/queries';
import { OrdersSearch } from '@/lib/search';
import { useMode } from '@/lib/session';

export const Route = createFileRoute('/_app/orders')({
  validateSearch: OrdersSearch,
  component: OrdersPage,
});

function OrdersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const mode = useMode();
  const orders = useOrders();

  return (
    <>
      <PageHeader
        title="Orders"
        description={
          mode === 'admin'
            ? 'Every checkout (Stripe test mode or the simulator), newest first.'
            : 'The public anonymized feed of recent checkouts.'
        }
      />
      {orders.isPending ? (
        <Loading label="orders" />
      ) : orders.isError ? (
        <QueryError error={orders.error} />
      ) : (
        <OrdersTable
          rows={orders.data}
          search={search}
          onSearchChange={(next) =>
            void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })
          }
        />
      )}
    </>
  );
}
