import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type FilterFn,
  type PaginationState,
  type SortingState,
  type Updater,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';

import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import type { OrderRow } from '@/lib/api';
import { ORDER_SORT_KEYS, type OrderSortKey, type OrdersSearch } from '@/lib/search';
import { cn, formatDateTime, formatMoney } from '@/lib/utils';

const STATUS_TONE: Record<OrderRow['status'], Tone> = {
  paid: 'success',
  pending: 'warning',
  failed: 'danger',
};

type Align = { align?: 'right' };
const isRight = (meta: unknown) => (meta as Align | undefined)?.align === 'right';

const resolve = <T,>(u: Updater<T>, prev: T): T =>
  typeof u === 'function' ? (u as (p: T) => T)(prev) : u;

/** Free-text search over tier, status, amount and session id. */
const matchesQuery: FilterFn<OrderRow> = (row, _columnId, value: string) => {
  const o = row.original;
  const hay = [o.tier, o.status, o.stripeSessionId ?? '', formatMoney(o.amountCents, o.currency)]
    .join(' ')
    .toLowerCase();
  return hay.includes(value.toLowerCase());
};

const columns: ColumnDef<OrderRow>[] = [
  {
    accessorKey: 'createdAt',
    header: 'Created',
    cell: ({ getValue }) => formatDateTime(getValue<string>()),
    sortingFn: 'datetime',
  },
  {
    accessorKey: 'tier',
    header: 'Tier',
    cell: ({ getValue }) => <span className="capitalize">{getValue<string>()}</span>,
  },
  {
    accessorKey: 'amountCents',
    header: 'Amount',
    cell: ({ row }) => formatMoney(row.original.amountCents, row.original.currency),
    meta: { align: 'right' } satisfies Align,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    filterFn: 'equalsString',
    cell: ({ getValue }) => {
      const s = getValue<OrderRow['status']>();
      return <Badge tone={STATUS_TONE[s]}>{s}</Badge>;
    },
  },
  {
    accessorKey: 'stripeSessionId',
    header: 'Checkout session',
    enableSorting: false,
    cell: ({ getValue }) => {
      const id = getValue<string | null>();
      return id ? (
        <code className="font-mono text-xs text-muted-foreground" title={id}>
          {id.length > 22 ? `${id.slice(0, 22)}…` : id}
        </code>
      ) : (
        <span className="text-xs text-muted-foreground">hidden in demo</span>
      );
    },
  },
];

type Props = {
  rows: OrderRow[];
  search: OrdersSearch;
  onSearchChange: (next: Partial<OrdersSearch>) => void;
  pageSize?: number;
};

/**
 * Sortable, filterable, paginated orders. All table state lives in the URL (typed search
 * params), so a sorted or filtered page is shareable and survives reloads.
 */
export function OrdersTable({ rows, search, onSearchChange, pageSize = 10 }: Props) {
  const sorting: SortingState = [{ id: search.sort, desc: search.dir === 'desc' }];
  const pagination: PaginationState = { pageIndex: search.page - 1, pageSize };

  // The dashboard does not use the React Compiler, so its memoization warning does not apply.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns,
    state: {
      sorting,
      pagination,
      globalFilter: search.q ?? '',
      columnFilters: search.status ? [{ id: 'status', value: search.status }] : [],
    },
    globalFilterFn: matchesQuery,
    autoResetPageIndex: false,
    onSortingChange: (u) => {
      const [next] = resolve(u, sorting);
      // Clicking a sorted column a third time clears sorting; keep it on desc instead.
      if (!next) return onSearchChange({ dir: 'desc', page: 1 });
      if ((ORDER_SORT_KEYS as readonly string[]).includes(next.id)) {
        onSearchChange({ sort: next.id as OrderSortKey, dir: next.desc ? 'desc' : 'asc', page: 1 });
      }
    },
    onPaginationChange: (u) => onSearchChange({ page: resolve(u, pagination).pageIndex + 1 }),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const filtered = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(1, table.getPageCount());

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          type="search"
          aria-label="Search orders"
          placeholder="Search tier, status, amount, session…"
          className="sm:max-w-xs"
          value={search.q ?? ''}
          onChange={(e) => onSearchChange({ q: e.target.value || undefined, page: 1 })}
        />
        <Select
          aria-label="Filter by status"
          className="sm:w-40"
          value={search.status ?? ''}
          onChange={(e) =>
            onSearchChange({
              status: (e.target.value || undefined) as OrdersSearch['status'],
              page: 1,
            })
          }
        >
          <option value="">All statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </Select>
        <p className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {filtered} of {rows.length} orders
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const sorted = h.column.getIsSorted();
                  const right = isRight(h.column.columnDef.meta);
                  const label = flexRender(h.column.columnDef.header, h.getContext());
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={cn('px-3 py-2 font-medium', right && 'text-right')}
                    >
                      {h.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className={cn(
                            'inline-flex items-center gap-1 rounded outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
                            right && 'flex-row-reverse',
                          )}
                        >
                          {label}
                          {sorted === 'asc' ? (
                            <ArrowUp className="size-3.5" aria-hidden />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-t">
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={cn(
                      'px-3 py-2',
                      isRight(cell.column.columnDef.meta) && 'text-right tabular-nums',
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
            {filtered === 0 && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-10 text-center text-muted-foreground"
                >
                  No orders match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav aria-label="Orders pages" className="flex items-center justify-end gap-2 text-sm">
        <span className="text-muted-foreground">
          Page {Math.min(search.page, pageCount)} of {pageCount}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous page"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next page"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          <ChevronRight />
        </Button>
      </nav>
    </div>
  );
}
