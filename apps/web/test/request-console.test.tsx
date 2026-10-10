import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RequestConsole, statusTone } from '@/components/lab/request-console';
import type { LogEntry } from '@/lib/lab/request-log';

const entry = (over: Partial<LogEntry> = {}): LogEntry => ({
  id: 1,
  method: 'GET',
  url: 'http://localhost:4000/lab/rate-limit/ping?x=1',
  status: 200,
  ms: 12.4,
  headers: { 'x-request-id': 'req-1', 'ratelimit-remaining': '19' },
  body: { ok: true },
  at: Date.now(),
  ...over,
});

describe('RequestConsole', () => {
  it('shows an empty state', () => {
    render(<RequestConsole entries={[]} />);
    expect(screen.getByText(/No requests yet/)).toBeInTheDocument();
  });

  it('renders method, status, short URL and latency per entry', () => {
    render(
      <RequestConsole
        entries={[
          entry(),
          entry({
            id: 2,
            method: 'POST',
            status: 429,
            url: 'http://localhost:4000/contact',
            ms: 3,
          }),
        ]}
      />,
    );
    const rows = screen.getAllByTestId('console-entry');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('GET')).toBeInTheDocument();
    expect(within(rows[0]!).getByTestId('console-status')).toHaveTextContent('200');
    expect(
      within(rows[0]!).getByText('localhost:4000/lab/rate-limit/ping?x=1'),
    ).toBeInTheDocument();
    expect(within(rows[0]!).getByText('12 ms')).toBeInTheDocument();
    expect(within(rows[1]!).getByTestId('console-status')).toHaveTextContent('429');
  });

  it('expands an entry (keyboard) to show headers and pretty JSON', async () => {
    const user = userEvent.setup();
    render(<RequestConsole entries={[entry()]} />);
    const toggle = screen.getByRole('button', { expanded: false });
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('ratelimit-remaining')).toBeInTheDocument();
    expect(screen.getByText('19')).toBeInTheDocument();
    expect(screen.getByText(/"ok": true/)).toBeInTheDocument();
    await user.keyboard(' ');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows network errors as ERR with the message', async () => {
    const user = userEvent.setup();
    render(
      <RequestConsole
        entries={[entry({ status: 0, error: 'Failed to fetch', body: null, headers: {} })]}
      />,
    );
    expect(screen.getByTestId('console-status')).toHaveTextContent('ERR');
    await user.click(screen.getByRole('button', { expanded: false }));
    expect(screen.getByText('Failed to fetch')).toBeInTheDocument();
  });

  it('clears via the Clear button', async () => {
    const onClear = vi.fn();
    render(<RequestConsole entries={[entry()]} onClear={onClear} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear request console' }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('maps statuses to tones', () => {
    expect(statusTone(200)).toContain('success');
    expect(statusTone(429)).toContain('amber');
    expect(statusTone(500)).toContain('destructive');
    expect(statusTone(0)).toContain('destructive');
  });
});
