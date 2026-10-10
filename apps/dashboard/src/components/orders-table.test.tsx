import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import type { OrderRow } from '@/lib/api';
import { OrdersSearch } from '@/lib/search';
import { orders } from '@/mocks/handlers';

import { OrdersTable } from './orders-table';

const rows: OrderRow[] = orders.map(({ updatedAt: _u, ...o }) => o);

/** Stands in for the router: holds the search params the table reads and writes. */
function Harness({ initial = {} }: { initial?: Record<string, unknown> }) {
  const [search, setSearch] = useState(() => OrdersSearch.parse(initial));
  return (
    <>
      <output data-testid="search">{JSON.stringify(search)}</output>
      <OrdersTable
        rows={rows}
        search={search}
        onSearchChange={(n) => setSearch((s) => ({ ...s, ...n }))}
      />
    </>
  );
}

const bodyRows = () => within(screen.getAllByRole('rowgroup')[1]!).getAllByRole('row');
const amounts = () => bodyRows().map((r) => within(r).getAllByRole('cell')[2]!.textContent);
const search = () => JSON.parse(screen.getByTestId('search').textContent!) as OrdersSearch;

describe('OrdersTable', () => {
  it('shows the first page of 10, newest first, with a count', () => {
    render(<Harness />);
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText('23 of 23 orders')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /created/i })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('sorts by amount when the header is clicked, and writes it to the search params', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /amount/i }));
    const first = search();
    expect(first.sort).toBe('amountCents');
    const sortedFirst = amounts();
    // Numbers sort descending first in TanStack Table; flip to ascending on the next click.
    await user.click(screen.getByRole('button', { name: /amount/i }));
    expect(search().dir).not.toBe(first.dir);
    const asc = search().dir === 'asc' ? amounts() : sortedFirst;
    expect(asc[0]).toBe('$5.00');
    expect(screen.getByRole('columnheader', { name: /amount/i })).toHaveAttribute('aria-sort');
  });

  it('filters by status and resets to page 1', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ page: 2 }} />);
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'failed');
    const failed = rows.filter((r) => r.status === 'failed').length;
    expect(screen.getByText(`${failed} of 23 orders`)).toBeInTheDocument();
    expect(search()).toMatchObject({ status: 'failed', page: 1 });
    for (const row of bodyRows()) expect(row).toHaveTextContent('failed');
  });

  it('free-text search matches tier and session id', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText('Search orders'), 'sponsor');
    expect(
      screen.getByText(`${rows.filter((r) => r.tier === 'sponsor').length} of 23 orders`),
    ).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search orders'));
    await user.type(screen.getByLabelText('Search orders'), rows[4]!.stripeSessionId!);
    expect(bodyRows()).toHaveLength(1);
  });

  it('paginates with next/previous and disables them at the ends', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const prev = screen.getByRole('button', { name: 'Previous page' });
    const next = screen.getByRole('button', { name: 'Next page' });
    expect(prev).toBeDisabled();
    await user.click(next);
    await user.click(next);
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(3);
    expect(next).toBeDisabled();
    expect(search().page).toBe(3);
  });

  it('renders state straight from a shared URL, and survives junk values', () => {
    render(<Harness initial={{ sort: 'nope', dir: 'sideways', page: -4, status: 'paid' }} />);
    expect(search()).toMatchObject({ sort: 'createdAt', dir: 'desc', page: 1, status: 'paid' });
    for (const row of bodyRows()) expect(row).toHaveTextContent('paid');
  });

  it('shows an empty state', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(screen.getByLabelText('Search orders'), 'no-such-order');
    expect(screen.getByText('No orders match these filters.')).toBeInTheDocument();
  });
});
