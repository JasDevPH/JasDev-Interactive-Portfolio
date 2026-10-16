import { randomBytes } from 'node:crypto';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

import { ApiError, PaymentsConfig, SimulatedCheckoutResult } from '@jasdev/contracts';
import Stripe from 'stripe';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { simulatedSessionId } from '../src/payments/simulated.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const newKey = () => `sim_${randomBytes(12).toString('hex')}`;

let ctx: TestContext;
// Only clean up rows this file created: the dev database also holds real Lab checkouts.
let startedAt: Date;
beforeAll(async () => {
  ctx = await makeTestApp({ rateLimitMax: 10_000, stripe: { mode: 'simulated' } });
  // Database clock, not the host clock (Docker VMs drift).
  startedAt = (await ctx.pool.query<{ t: Date }>('SELECT now() AS t')).rows[0]!.t;
});
afterAll(async () => {
  await ctx.pool.query(
    `DELETE FROM stripe_events
      WHERE (stripe_session_id LIKE 'cs_test_sim%' OR id LIKE 'evt_sim_%') AND received_at >= $1`,
    [startedAt],
  );
  await ctx.pool.query(
    `DELETE FROM orders WHERE stripe_session_id LIKE 'cs_test_sim%' AND created_at >= $1`,
    [startedAt],
  );
  await ctx.close();
});

async function startCheckout(tier = 'coffee', key = newKey()) {
  const res = await request(ctx.app)
    .post('/payments/checkout-session')
    .set('Idempotency-Key', key)
    .send({ tier });
  expect(res.status).toBe(201);
  const path = new URL(res.body.url as string).pathname;
  return { key, sessionId: res.body.sessionId as string, path, url: res.body.url as string };
}

const complete = (path: string, outcome: string) =>
  request(ctx.app).post(`${path}/complete`).type('form').send({ outcome });

async function orderStatus(sessionId: string) {
  const { rows } = await ctx.pool.query<{ status: string }>(
    'SELECT status FROM orders WHERE stripe_session_id = $1',
    [sessionId],
  );
  return rows[0]?.status;
}

describe('simulated Stripe mode', () => {
  it('GET /payments/tiers reports the mode and server-side prices', async () => {
    const res = await request(ctx.app).get('/payments/tiers');
    expect(res.status).toBe(200);
    const body = PaymentsConfig.parse(res.body);
    expect(body.mode).toBe('simulated');
    expect(body.tiers.map((t) => [t.id, t.amountCents])).toEqual([
      ['coffee', 500],
      ['lunch', 1500],
      ['sponsor', 5000],
    ]);
  });

  it('checkout returns a session served by the gateway test checkout page', async () => {
    const { sessionId, url, key } = await startCheckout('lunch');
    expect(sessionId).toBe(simulatedSessionId(key));
    expect(url).toBe(
      `${ctx.config.stripe.gatewayPublicUrl}/payments/simulated-checkout/${sessionId}`,
    );
    expect(await orderStatus(sessionId)).toBe('pending');

    const page = await request(ctx.app).get(new URL(url).pathname);
    expect(page.status).toBe(200);
    expect(page.headers['content-type']).toMatch(/text\/html/);
    expect(page.text).toContain('SIMULATED STRIPE');
    expect(page.text).toContain('NO REAL PAYMENT');
    expect(page.text).toContain('$15.00');
    expect(page.headers['content-security-policy']).toContain("default-src 'self'");
    // Regression: helmet's no-referrer made browsers send Origin: null on the Pay form POST.
    expect(page.headers['referrer-policy']).toBe('same-origin');
  });

  it('Pay sends a Stripe-signed webhook that the real webhook handler verifies and applies', async () => {
    const { sessionId, path } = await startCheckout();
    const res = await complete(path, 'paid');
    expect(res.status).toBe(200);
    expect(res.text).toContain('checkout.session.completed');
    expect(res.text).toMatch(/gateway \(loopback\): <strong>200<\/strong>/);
    expect(res.text).toContain('Order status when sent: <strong>paid</strong>');
    expect(res.text).toContain(`session_id=${sessionId}`); // return link -> success page
    expect(await orderStatus(sessionId)).toBe('paid');

    const timeline = await request(ctx.app).get(`/lab/payments/timeline/${sessionId}`);
    expect(timeline.body.events.map((e: { type: string }) => e.type)).toEqual([
      'checkout.session.completed',
    ]);
  });

  it('answers JSON for the in-page checkout modal when asked for it', async () => {
    const { sessionId, path } = await startCheckout();
    const res = await request(ctx.app)
      .post(`${path}/complete`)
      .set('Accept', 'application/json')
      .type('form')
      .send({ outcome: 'declined' });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    const body = SimulatedCheckoutResult.parse(res.body);
    expect(body).toMatchObject({
      eventType: 'payment_intent.payment_failed',
      deliveredTo: 'gateway (loopback)',
      deliveryStatus: 200,
      status: 'failed',
    });
    expect(body.returnUrl).toContain(`/lab/payments/success?session_id=${sessionId}`);
  });

  it('Resend re-delivers the same event id and the gateway ignores it as a duplicate', async () => {
    const { sessionId, path } = await startCheckout();
    await complete(path, 'paid');
    const resend = await complete(path, 'resend');
    expect(resend.status).toBe(200);
    expect(resend.text).toContain('(duplicate, ignored by the gateway)');

    const { rows } = await ctx.pool.query(
      'SELECT id FROM stripe_events WHERE stripe_session_id = $1',
      [sessionId],
    );
    expect(rows).toHaveLength(1);
    expect(resend.text).toContain(rows[0]?.id as string);
  });

  it('Decline sends payment_intent.payment_failed and marks the order failed', async () => {
    const { sessionId, path } = await startCheckout();
    const res = await complete(path, 'declined');
    expect(res.status).toBe(200);
    expect(res.text).toContain('payment_intent.payment_failed');
    // Declined orders also return to the success page (it shows "failed"), not to cancel.
    expect(res.text).toContain(`/lab/payments/success?session_id=${sessionId}`);
    expect(await orderStatus(sessionId)).toBe('failed');
  });

  it('replays the session for a repeated key and rejects a reused key with other params', async () => {
    const key = newKey();
    const a = await startCheckout('coffee', key);
    const b = await startCheckout('coffee', key);
    expect(b.sessionId).toBe(a.sessionId);

    const conflict = await request(ctx.app)
      .post('/payments/checkout-session')
      .set('Idempotency-Key', key)
      .send({ tier: 'sponsor' });
    expect(conflict.status).toBe(409);
  });

  it('the Pay form POST is accepted with its own Origin and refused with Origin: null', async () => {
    const { path, sessionId } = await startCheckout();
    const own = await request(ctx.app)
      .post(`${path}/complete`)
      .set('Origin', ctx.config.stripe.gatewayPublicUrl)
      .type('form')
      .send({ outcome: 'declined' });
    expect(own.status).toBe(200);
    expect(await orderStatus(sessionId)).toBe('failed');
    const nullOrigin = await request(ctx.app)
      .post(`${path}/complete`)
      .set('Origin', 'null')
      .type('form')
      .send({ outcome: 'resend' });
    expect(nullOrigin.status).toBe(403);
  });

  it('rejects unknown sessions, bad ids, bad outcomes and resend before any event', async () => {
    const unknown = `/payments/simulated-checkout/${simulatedSessionId(newKey())}`;
    expect((await request(ctx.app).get(unknown)).status).toBe(404);
    expect(
      (await request(ctx.app).get('/payments/simulated-checkout/cs_test_real123')).status,
    ).toBe(404);

    const { path } = await startCheckout();
    const bad = await complete(path, 'refund');
    expect(bad.status).toBe(400);
    expect(ApiError.parse(bad.body).error.code).toBe('VALIDATION_ERROR');
    expect((await complete(path, 'resend')).status).toBe(404);
  });

  it('delivers to SIMULATED_WEBHOOK_URL (e.g. Webhook Relay) with a valid Stripe signature', async () => {
    // Stand-in for Webhook Relay's public input URL: capture what the gateway sends.
    const received: { headers: IncomingHttpHeaders; body: string }[] = [];
    const relay = createServer((req, res) => {
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"status":"ok"}');
      });
    });
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    const { port } = relay.address() as AddressInfo;

    const relayed = await makeTestApp({
      rateLimitMax: 10_000,
      stripe: {
        mode: 'simulated',
        simulatedWebhookUrl: `http://127.0.0.1:${port}/v1/webhooks/test`,
      },
    });
    try {
      const co = await request(relayed.app)
        .post('/payments/checkout-session')
        .set('Idempotency-Key', newKey())
        .send({ tier: 'coffee' });
      const res = await request(relayed.app)
        .post(`${new URL(co.body.url).pathname}/complete`)
        .type('form')
        .send({ outcome: 'paid' });
      expect(res.text).toMatch(/Webhook Relay: <strong>200<\/strong>/);

      expect(received).toHaveLength(1);
      const { headers, body } = received[0] ?? { headers: {}, body: '' };
      expect(headers['content-type']).toBe('application/json');
      // Whatever Relay forwards must verify exactly like a real Stripe delivery.
      const event = new Stripe('sk_test_x').webhooks.constructEvent(
        body,
        headers['stripe-signature'] as string,
        relayed.config.stripe.webhookSecret,
      );
      expect(event.type).toBe('checkout.session.completed');
      expect((event.data.object as { id: string }).id).toBe(co.body.sessionId);
    } finally {
      await relayed.close();
      await new Promise<void>((r) => relay.close(() => r()));
    }
  });

  it('is not mounted in stripe mode', async () => {
    const stripeMode = await makeTestApp({
      rateLimitMax: 10_000,
      stripe: { mode: 'stripe', secretKey: 'sk_test_fake' },
    });
    try {
      const res = await request(stripeMode.app).get(
        `/payments/simulated-checkout/${simulatedSessionId(newKey())}`,
      );
      expect(res.status).toBe(404);
      expect(ApiError.parse(res.body).error.message).toMatch(/^Route GET/);
      const tiers = await request(stripeMode.app).get('/payments/tiers');
      expect(tiers.body.mode).toBe('stripe');
    } finally {
      await stripeMode.close();
    }
  });
});
