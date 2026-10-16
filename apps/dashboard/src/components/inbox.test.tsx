import type { InboxThread, InboxThreadDetail } from '@jasdev/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { GW } from '@/mocks/handlers';
import { server } from '@/test/setup';
import { makeServices } from '@/test/utils';

import { InboxView, splitQuoted } from './inbox';

const thread: InboxThread = {
  id: 'thr-1',
  subject: 'Thanks for reaching out',
  counterpart: { name: 'Ada Lovelace', email: 'ada@example.test' },
  messageCount: 2,
  unread: true,
  awaitingReply: false,
  folder: 'inbox',
  lastActivityAt: new Date().toISOString(),
  topic: 'project',
};

const detail: InboxThreadDetail = {
  thread,
  inquiries: [
    {
      id: '00000000-0000-4000-8000-000000000001',
      topic: 'project',
      name: 'Ada Lovelace',
      message: 'Loved the Lab demos!',
      createdAt: new Date().toISOString(),
    },
  ],
  messages: [
    {
      id: 'em-1',
      direction: 'outbound',
      from: { name: 'Jay', email: 'contact@example.test' },
      to: ['ada@example.test'],
      subject: 'Thanks for reaching out',
      text: 'Hi Ada,\n\nThanks for your message.',
      html: null,
      sentAt: new Date().toISOString(),
    },
    {
      id: 'em-2',
      direction: 'inbound',
      from: { name: 'Ada Lovelace', email: 'ada@example.test' },
      to: ['contact@example.test'],
      subject: 'Re: Thanks for reaching out',
      text: 'Can we talk on Friday?\n\nOn Thu, Oct 16, 2026 Jay wrote:\n> Hi Ada,',
      html: null,
      sentAt: new Date().toISOString(),
    },
  ],
};

function Harness() {
  const [threadId, setThreadId] = useState<string | undefined>();
  return (
    <InboxView folder="inbox" threadId={threadId} onSelect={setThreadId} onFolder={() => {}} />
  );
}

async function renderAsAdmin() {
  const s = makeServices();
  await s.auth.login('admin@example.test', 'correct horse battery');
  render(<Harness />, { wrapper: s.wrapper });
  return s;
}

describe('InboxView (admin)', () => {
  it('lists conversations, opens one, and replies in the thread', async () => {
    let replied: unknown;
    server.use(
      http.get(`${GW}/admin/inbox`, () => HttpResponse.json([thread])),
      http.get(`${GW}/admin/inbox/thr-1`, () => HttpResponse.json(detail)),
      http.post(`${GW}/admin/inbox/thr-1/reply`, async ({ request }) => {
        replied = await request.json();
        return HttpResponse.json({ id: 'em-3' }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    await renderAsAdmin();

    const row = await screen.findByTestId('thread-row');
    expect(within(row).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(row).getByLabelText('Unread')).toBeInTheDocument();
    expect(within(row).getByTestId('topic-badge')).toHaveTextContent('Project inquiry');
    await user.click(row);

    const view = await screen.findByTestId('thread-view');
    expect(within(view).getByTestId('inquiry')).toHaveTextContent('Loved the Lab demos!');
    const messages = within(view).getAllByTestId('message');
    expect(messages).toHaveLength(2);
    expect(messages[0]).toHaveTextContent('Automatic confirmation');
    // Quoted history is collapsed behind a toggle.
    expect(messages[1]).toHaveTextContent('Can we talk on Friday?');
    expect(messages[1]).not.toHaveTextContent('Jay wrote');

    await user.type(screen.getByTestId('reply-text'), 'Friday works. 3pm?');
    await user.click(screen.getByTestId('reply-send'));
    await waitFor(() => expect(replied).toEqual({ text: 'Friday works. 3pm?' }));
    expect(await screen.findByText('Reply sent from the inbox address.')).toBeInTheDocument();
    expect(screen.getByTestId('reply-text')).toHaveValue('');
  });

  it('shows the provider error when the inbox is unavailable', async () => {
    server.use(
      http.get(`${GW}/admin/inbox`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Email is not configured',
              requestId: 'r',
            },
          },
          { status: 503 },
        ),
      ),
    );
    await renderAsAdmin();
    expect(await screen.findByRole('alert')).toHaveTextContent('Email is not configured');
  });
});

describe('InboxView (demo)', () => {
  it('shows sample conversations only, with replying disabled', async () => {
    const s = makeServices();
    s.auth.enterDemo();
    const user = userEvent.setup();
    render(<Harness />, { wrapper: s.wrapper });
    const rows = await screen.findAllByTestId('thread-row');
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r).toHaveTextContent(/Maria Santos|Daniel Cruz/);
    await user.click(rows[0]!);
    expect(await screen.findByTestId('reply-text')).toBeDisabled();
    expect(screen.getByTestId('reply-send')).toBeDisabled();
  });
});

describe('splitQuoted', () => {
  it('separates new text from quoted history', () => {
    expect(splitQuoted('Sounds good.\n\nOn Mon, Ada wrote:\n> hi')).toEqual({
      body: 'Sounds good.',
      quoted: 'On Mon, Ada wrote:\n> hi',
    });
    expect(splitQuoted('No quote here').quoted).toBe('');
  });
});
