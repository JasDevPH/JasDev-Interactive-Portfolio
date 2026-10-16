import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { ApiError, InboxThread, InboxThreadDetail } from '@jasdev/contracts';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { EmailConfig } from '../src/config/env.ts';
import { signSvix, verifySvix } from '../src/email/webhookSignature.ts';
import { hashPassword } from '../src/lib/password.ts';
import { PASSWORD, uniqueEmail } from './authHelpers.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const INBOX_ID = 'inbox-test-1';
const INBOX = 'contact@portfolio.test';
const OWNER = 'owner@portfolio.test';
const SECRET = `whsec_${Buffer.from('test-webhook-secret-0123456789').toString('base64')}`;
const marker = `inbox-${Date.now()}`;
const visitor = `${marker}@example.test`;

type Call = { method: string; path: string; body: Record<string, unknown>; key?: string };

/** Stand-in for api.resend.com: records every call and serves one canned conversation. */
const calls: Call[] = [];
let resendDown = false;
let fake: Server;
let ctx: TestContext;
let adminToken = '';
let demoToken = '';

const thread = (over: Record<string, unknown> = {}) => ({
  id: 'thr-1',
  subject: 'Thanks for reaching out',
  from: `Jay Arnon Sinahunon <${INBOX}>`,
  to: [visitor],
  email_count: 1,
  read: true,
  received_at: '2026-10-16T01:00:00.000Z',
  folder: 'sent',
  ...over,
});

function respond(c: Call): { status: number; body: unknown } {
  if (resendDown) return { status: 500, body: { message: 'boom' } };
  const p = c.path;
  if (c.method === 'POST' && p === '/emails') return { status: 200, body: { id: 'em-notify' } };
  if (c.method === 'POST' && p === `/inboxes/${INBOX_ID}/drafts`)
    return { status: 200, body: { object: 'inbox_draft', id: 'dr-1' } };
  if (c.method === 'POST' && p === `/inboxes/${INBOX_ID}/drafts/dr-1/send`)
    return { status: 200, body: { id: 'em-sent' } };
  if (c.method === 'GET' && p.startsWith(`/inboxes/${INBOX_ID}/threads?`)) {
    // Like Resend: `folders` is comma-separated; an unknown `folder` param would be ignored.
    const folders = (new URLSearchParams(p.split('?')[1]).get('folders') ?? 'inbox').split(',');
    const data = [
      ...(folders.includes('sent') ? [thread()] : []),
      ...(folders.includes('inbox')
        ? [
            thread({
              id: 'thr-2',
              subject: 'Question about a project',
              from: `Grace Hopper <grace@example.test>`,
              to: [INBOX],
              email_count: 2,
              read: false,
              received_at: '2026-10-16T02:00:00.000Z',
              folder: 'inbox',
            }),
          ]
        : []),
    ];
    return { status: 200, body: { object: 'list', has_more: false, data } };
  }
  if (c.method === 'GET' && p === `/inboxes/${INBOX_ID}/threads/thr-1`)
    // The real "Retrieve thread" answer: no participants, count or timestamps.
    return {
      status: 200,
      body: {
        object: 'inbox_thread',
        id: 'thr-1',
        subject: 'Thanks for reaching out',
        folder: 'sent',
        labels: [],
        read: false,
      },
    };
  if (c.method === 'GET' && p === `/inboxes/${INBOX_ID}/threads/thr-1/emails`)
    return {
      status: 200,
      body: {
        object: 'list',
        has_more: false,
        data: [
          {
            id: 'em-auto',
            direction: 'outbound',
            from: `Jay Arnon Sinahunon <${INBOX}>`,
            to: [visitor],
            subject: 'Thanks for reaching out',
            html: '<p>Hi Ada,</p><p>Thanks for your message.</p>',
            text: null,
            received_at: '2026-10-16T01:00:00.000Z',
          },
        ],
      },
    };
  if (c.method === 'PATCH' && p === `/inboxes/${INBOX_ID}/threads/thr-1`)
    return { status: 200, body: { object: 'inbox_thread', id: 'thr-1' } };
  return { status: 404, body: { message: 'not found' } };
}

const email: EmailConfig = {
  apiKey: 're_test_key',
  apiUrl: '',
  inboxId: INBOX_ID,
  inboxAddress: INBOX,
  notifyTo: OWNER,
  webhookSecret: SECRET,
  dashboardUrl: 'https://dashboard.portfolio.test',
};

async function login(addr: string) {
  const res = await request(ctx.app).post('/auth/login').send({ email: addr, password: PASSWORD });
  return res.body.accessToken as string;
}

/** The contact route sends its emails after answering; wait until they have gone out. */
async function waitForCalls(n: number) {
  for (let i = 0; i < 50 && calls.length < n; i++) await new Promise((r) => setTimeout(r, 20));
}

beforeAll(async () => {
  fake = createServer((req, res) => {
    let raw = '';
    req.on('data', (c: Buffer) => (raw += c.toString()));
    req.on('end', () => {
      const call: Call = {
        method: req.method ?? '',
        path: req.url ?? '',
        body: raw ? (JSON.parse(raw) as Record<string, unknown>) : {},
        ...(req.headers['idempotency-key'] ? { key: String(req.headers['idempotency-key']) } : {}),
      };
      calls.push(call);
      const { status, body } = respond(call);
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', () => r()));
  email.apiUrl = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;

  ctx = await makeTestApp({ rateLimitMax: 10_000, email });
  const adminEmail = uniqueEmail();
  await ctx.pool.query(`INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')`, [
    adminEmail,
    await hashPassword(PASSWORD),
  ]);
  adminToken = await login(adminEmail);
  const demoEmail = uniqueEmail();
  await request(ctx.app).post('/auth/register').send({ email: demoEmail, password: PASSWORD });
  demoToken = await login(demoEmail);
});

afterAll(async () => {
  await ctx.pool.query('DELETE FROM contact_messages WHERE email LIKE $1', [`${marker}%`]);
  await ctx.close();
  await new Promise<void>((r) => fake.close(() => r()));
});

beforeEach(() => {
  calls.length = 0;
  resendDown = false;
});

const asAdmin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);

describe('contact form emails', () => {
  it('sends the visitor a confirmation from the inbox and notifies the owner', async () => {
    const res = await request(ctx.app).post('/contact').send({
      topic: 'project',
      name: 'Ada Lovelace',
      email: visitor,
      message: 'Loved the Lab <b>demos</b>!',
    });
    expect(res.status).toBe(202);
    await waitForCalls(3);

    const draft = calls.find((c) => c.path === `/inboxes/${INBOX_ID}/drafts`);
    expect(draft?.body.to).toEqual([visitor]);
    expect(draft?.body.subject).toBe('Thanks for reaching out');
    expect(draft?.body.text).toContain('Hi Ada,');
    // Visitor text is escaped in the HTML part.
    expect(draft?.body.html).toContain('Loved the Lab &lt;b&gt;demos&lt;/b&gt;!');
    const send = calls.find((c) => c.path === `/inboxes/${INBOX_ID}/drafts/dr-1/send`);
    expect(send?.key).toMatch(/^contact-auto-reply-[0-9a-f-]{36}$/);

    const notify = calls.find((c) => c.path === '/emails');
    expect(notify?.body).toMatchObject({
      from: `Portfolio inbox <${INBOX}>`,
      to: [OWNER],
      subject: 'New project inquiry from Ada Lovelace',
    });
    expect(notify?.body.text).toContain('https://dashboard.portfolio.test/inbox');
    expect(notify?.key).toMatch(/^contact-notify-/);
  });

  it('still stores the message and answers 202 when Resend is down', async () => {
    resendDown = true;
    const addr = `${marker}-down@example.test`;
    const res = await request(ctx.app)
      .post('/contact')
      .send({ topic: 'other', name: 'Ada', email: addr, message: 'Is anyone there?' });
    expect(res.status).toBe(202);
    const { rows } = await ctx.pool.query('SELECT 1 FROM contact_messages WHERE email = $1', [
      addr,
    ]);
    expect(rows).toHaveLength(1);
  });
});

describe('admin inbox', () => {
  it('requires an admin', async () => {
    expect((await request(ctx.app).get('/admin/inbox')).status).toBe(401);
    const demo = await request(ctx.app)
      .get('/admin/inbox')
      .set('Authorization', `Bearer ${demoToken}`);
    expect(demo.status).toBe(403);
  });

  it('lists inbox + sent threads newest first, with the visitor as counterpart', async () => {
    const res = await asAdmin(request(ctx.app).get('/admin/inbox'));
    expect(res.status).toBe(200);
    const threads = z.array(InboxThread).parse(res.body);
    expect(threads.map((t) => t.id)).toEqual(['thr-2', 'thr-1']);
    expect(threads[0]).toMatchObject({
      counterpart: { name: 'Grace Hopper', email: 'grace@example.test' },
      unread: true,
      awaitingReply: false,
      topic: null, // a plain email, no contact-form message
    });
    // Only the automatic confirmation so far: flagged as waiting for a first answer.
    expect(threads[1]).toMatchObject({
      // The bare address gets the name typed in the contact form (stored by the first test).
      counterpart: { name: 'Ada Lovelace', email: visitor },
      awaitingReply: true,
      topic: 'project', // from the first contact-form test
      folder: 'sent',
    });
  });

  it('opens a thread: messages, earlier contact-form messages, and marks it read', async () => {
    await request(ctx.app).post('/contact').send({
      topic: 'job',
      name: 'Ada Lovelace',
      email: visitor,
      message: 'Second message from Ada.',
    });
    calls.length = 0;
    const res = await asAdmin(request(ctx.app).get('/admin/inbox/thr-1'));
    expect(res.status).toBe(200);
    const detail = InboxThreadDetail.parse(res.body);
    expect(detail.messages[0]).toMatchObject({ direction: 'outbound', id: 'em-auto' });
    expect(detail.messages[0]?.text).toContain('Thanks for your message.');
    expect(detail.inquiries.map((i) => i.message)).toContain('Second message from Ada.');
    // Newest contact-form message first: its topic labels the conversation.
    expect(detail.inquiries[0]).toMatchObject({
      topic: 'job',
      message: 'Second message from Ada.',
    });
    expect(detail.thread.topic).toBe('job');
    expect(calls).toContainEqual(
      expect.objectContaining({ method: 'PATCH', body: { read: true } }),
    );
  });

  it('replies to the visitor in the same thread', async () => {
    const res = await asAdmin(request(ctx.app).post('/admin/inbox/thr-1/reply')).send({
      text: 'Hi Ada,\n\nHappy to talk. Does Friday work?',
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 'em-sent' });
    const draft = calls.find((c) => c.path === `/inboxes/${INBOX_ID}/drafts`);
    expect(draft?.body).toMatchObject({
      to: [visitor],
      thread_id: 'thr-1',
      reply_to_email_id: 'em-auto',
      subject: 'Re: Thanks for reaching out',
      text: 'Hi Ada,\n\nHappy to talk. Does Friday work?',
    });
    expect(draft?.body.html).toContain('Does Friday work?');
  });

  it('validates replies, thread ids and patches', async () => {
    const empty = await asAdmin(request(ctx.app).post('/admin/inbox/thr-1/reply')).send({
      text: '   ',
    });
    expect(empty.status).toBe(400);
    expect(ApiError.parse(empty.body).error.code).toBe('VALIDATION_ERROR');
    expect((await asAdmin(request(ctx.app).get('/admin/inbox/bad%20id'))).status).toBe(400);
    const patch = await asAdmin(request(ctx.app).patch('/admin/inbox/thr-1')).send({});
    expect(patch.status).toBe(400);
  });

  it('archives a thread', async () => {
    const res = await asAdmin(request(ctx.app).patch('/admin/inbox/thr-1')).send({
      folder: 'archive',
    });
    expect(res.status).toBe(204);
    expect(calls).toContainEqual(
      expect.objectContaining({ method: 'PATCH', body: { folder: 'archive' } }),
    );
  });

  it('maps a missing thread to 404 and a provider outage to 503', async () => {
    expect((await asAdmin(request(ctx.app).get('/admin/inbox/thr-404'))).status).toBe(404);
    resendDown = true;
    const res = await asAdmin(request(ctx.app).get('/admin/inbox'));
    expect(res.status).toBe(503);
  });

  it('answers 503 when email is not configured', async () => {
    const off = await makeTestApp({ rateLimitMax: 10_000 });
    try {
      const res = await request(off.app)
        .get('/admin/inbox')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(503);
    } finally {
      await off.close();
    }
  });
});

describe('POST /webhooks/resend', () => {
  function deliver(event: unknown, opts: { secret?: string; at?: number } = {}) {
    const body = JSON.stringify(event);
    const id = `msg_${randomUUID()}`;
    const ts = opts.at ?? Math.floor(Date.now() / 1000);
    return request(ctx.app)
      .post('/webhooks/resend')
      .set('Content-Type', 'application/json')
      .set('svix-id', id)
      .set('svix-timestamp', String(ts))
      .set('svix-signature', signSvix(opts.secret ?? SECRET, id, ts, body))
      .send(body);
  }
  const received = (
    from: string,
    over: { direction?: 'inbound' | 'outbound'; inboxId?: string } = {},
  ) => ({
    type: 'inbox.email.received',
    created_at: '2026-10-16T02:00:00.000Z',
    data: {
      source: 'system',
      inbox_id: over.inboxId ?? INBOX_ID,
      thread_id: 'thr-1',
      email_id: `em-${randomUUID()}`,
      email: {
        direction: over.direction ?? 'inbound',
        from,
        to: [INBOX],
        subject: 'Re: Thanks for reaching out',
      },
    },
  });

  it('notifies the owner when a visitor writes to the inbox, linking the thread', async () => {
    const res = await deliver(received('Ada Lovelace <ada@example.test>'));
    expect(res.status).toBe(200);
    const notify = calls.find((c) => c.path === '/emails');
    expect(notify?.body).toMatchObject({
      to: [OWNER],
      subject: 'New reply from Ada Lovelace <ada@example.test>',
    });
    expect(notify?.body.text).toContain('https://dashboard.portfolio.test/inbox?thread=thr-1');
  });

  it('ignores our own mail, other inboxes and other event types', async () => {
    expect((await deliver(received(INBOX))).status).toBe(200);
    expect((await deliver(received('ada@example.test', { direction: 'outbound' }))).status).toBe(
      200,
    );
    expect((await deliver(received('ada@example.test', { inboxId: 'other' }))).status).toBe(200);
    expect((await deliver({ type: 'email.delivered', data: {} })).status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it('rejects bad signatures and stale timestamps', async () => {
    const forged = await deliver(received('x@example.test'), {
      secret: `whsec_${Buffer.from('wrong').toString('base64')}`,
    });
    expect(forged.status).toBe(401);
    const stale = await deliver(received('x@example.test'), {
      at: Math.floor(Date.now() / 1000) - 3600,
    });
    expect(stale.status).toBe(401);
    expect(calls).toHaveLength(0);
  });
});

describe('verifySvix', () => {
  it('accepts any of several space-separated signatures (secret rotation)', () => {
    const sig = signSvix(SECRET, 'msg_1', 1_000, '{}');
    const headers = { id: 'msg_1', timestamp: '1000', signature: `v1,bogus ${sig}` };
    expect(verifySvix(SECRET, headers, '{}', 1_000)).toBe(true);
    expect(verifySvix(SECRET, headers, '{"x":1}', 1_000)).toBe(false);
  });
});
