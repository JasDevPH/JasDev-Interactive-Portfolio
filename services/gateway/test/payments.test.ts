import { randomBytes } from 'node:crypto';

import { ApiError, CheckoutSessionResponse, PaymentTimeline, PublicOrder } from '@jasdev/contracts';
import Stripe from 'stripe';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { loadConfig } from '../src/config/env.ts';
import {
  createStripeProvider,
  PaymentProviderError,
  type CheckoutSessionInput,
  type PaymentsProvider,
} from '../src/payments/provider.ts';
import { orderIdFromIdempotencyKey } from '../src/payments/service.ts';
import { TIERS } from '../src/payments/tiers.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? '';
const signer = new Stripe('sk_test_signer_only');
const realProvider = createStripeProvider('sk_test_verifier_only');

const rid = () => randomBytes(6).toString('hex');
const newKey = () => `idem_${rid()}${rid()}`;

/** Stripe mock: records calls, replays the same session for a repeated Idempotency-Key. */
class FakeStripe implements PaymentsProvider {
  calls: { input: CheckoutSessionInput; idempotencyKey: string }[] = [];
  failWith: Error | undefined;
  private sessions = new Map<string, { id: string; url: string }>();

  async createCheckoutSession(input: CheckoutSessionInput, idempotencyKey: string) {
    this.calls.push({ input, idempotencyKey });
    if (this.failWith) throw this.failWith;
    let s = this.sessions.get(idempotencyKey);
    if (!s) {
      const id = `cs_test_t${rid()}`;
      s = { id, url: `https://checkout.stripe.com/c/pay/${id}` };
      this.sessions.set(idempotencyKey, s);
    }
    return s;
  }

  constructWebhookEvent(rawBody: Buffer, signature: string, secret: string) {
    return realProvider.constructWebhookEvent(rawBody, signature, secret);
  }
}

let ctx: TestContext;
let fake: FakeStripe;

beforeAll(async () => {
  fake = new FakeStripe();
  ctx = await makeTestApp({ rateLimitMax: 10_000, paymentsProvider: fake });
});
beforeEach(() => {
  fake.calls = [];
  fake.failWith = undefined;
});
afterAll(async () => {
  await ctx.pool.query(`DELETE FROM stripe_events WHERE id LIKE 'evt_t%'`);
  await ctx.pool.query(`DELETE FROM orders WHERE stripe_session_id LIKE 'cs_test_t%'`);
  await ctx.close();
});

function checkout(body: unknown, key: string | undefined = newKey()) {
  const req = request(ctx.app)
    .post('/payments/checkout-session')
    .send(body as object);
  return key ? req.set('Idempotency-Key', key) : req;
}

/** Sends a webhook signed exactly like Stripe does. */
function deliver(event: object, opts: { secret?: string; tamper?: boolean } = {}) {
  const payload = JSON.stringify(event);
  const header = signer.webhooks.generateTestHeaderString({
    payload,
    secret: opts.secret ?? WEBHOOK_SECRET,
  });
  const body = opts.tamper ? payload.replace('"paid"', '"unpaid"') : payload;
  return request(ctx.app)
    .post('/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', header)
    .send(body);
}

function completedEvent(sessionId: string, extra: Record<string, unknown> = {}) {
  return {
    id: `evt_t${rid()}`,
    object: 'event',
    type: 'checkout.session.completed',
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: sessionId,
        object: 'checkout.session',
        payment_status: 'paid',
        payment_intent: `pi_t${rid()}`,
        amount_total: 500,
        currency: 'usd',
        metadata: {},
        ...extra,
      },
    },
  };
}

function failedEvent(orderId: string) {
  return {
    id: `evt_t${rid()}`,
    object: 'event',
    type: 'payment_intent.payment_failed',
    created: Math.floor(Date.now() / 1000),
    data: {
      object: { id: `pi_t${rid()}`, object: 'payment_intent', metadata: { order_id: orderId } },
    },
  };
}

async function orderBySession(sessionId: string) {
  const { rows } = await ctx.pool.query<{
    id: string;
    status: string;
    amount_cents: number;
    stripe_payment_intent_id: string | null;
  }>('SELECT * FROM orders WHERE stripe_session_id = $1', [sessionId]);
  return rows;
}

async function createOrder(tier = 'coffee') {
  const key = newKey();
  const res = await checkout({ tier }, key);
  expect(res.status).toBe(201);
  return { key, sessionId: res.body.sessionId as string, orderId: orderIdFromIdempotencyKey(key) };
}

describe('POST /payments/checkout-session (Stripe mocked)', () => {
  it('creates a session priced from the server-side tier and stores a pending order', async () => {
    const key = newKey();
    const res = await checkout({ tier: 'lunch' }, key);
    expect(res.status).toBe(201);
    const body = CheckoutSessionResponse.parse(res.body);

    expect(fake.calls).toHaveLength(1);
    const call = fake.calls[0];
    expect(call?.idempotencyKey).toBe(key);
    expect(call?.input.tier).toEqual(TIERS.lunch);
    expect(call?.input.tier.amountCents).toBe(1500);
    expect(call?.input.orderId).toBe(orderIdFromIdempotencyKey(key));

    const [order] = await orderBySession(body.sessionId);
    expect(order).toMatchObject({ status: 'pending', amount_cents: 1500, id: call?.input.orderId });
  });

  it.each([
    ['amount', { tier: 'coffee', amount: 1 }],
    ['amountCents', { tier: 'coffee', amountCents: 1 }],
    ['price', { tier: 'coffee', price: { unit_amount: 1 } }],
    ['only an amount', { amount: 1 }],
    ['unknown tier', { tier: 'yacht' }],
  ])('rejects a client-supplied %s with 400 and never calls Stripe', async (_label, body) => {
    const res = await checkout(body);
    expect(res.status).toBe(400);
    expect(ApiError.parse(res.body).error.code).toBe('VALIDATION_ERROR');
    expect(fake.calls).toHaveLength(0);
  });

  it.each([
    ['missing', undefined],
    ['too short', 'abc'],
    ['unsafe characters', 'key with spaces!'],
  ])('requires a valid Idempotency-Key (%s)', async (_label, key) => {
    const req = request(ctx.app).post('/payments/checkout-session').send({ tier: 'coffee' });
    const res = await (key ? req.set('Idempotency-Key', key) : req);
    expect(res.status).toBe(400);
    expect(fake.calls).toHaveLength(0);
  });

  it('a retried request with the same key returns the same session and one order', async () => {
    const key = newKey();
    const a = await checkout({ tier: 'coffee' }, key);
    const b = await checkout({ tier: 'coffee' }, key);
    expect(b.body).toEqual(a.body);
    expect(fake.calls.map((c) => c.input.orderId)).toEqual([
      orderIdFromIdempotencyKey(key),
      orderIdFromIdempotencyKey(key),
    ]);
    expect(await orderBySession(a.body.sessionId)).toHaveLength(1);
  });

  it('maps a Stripe idempotency conflict to 409 and other Stripe failures to 503', async () => {
    fake.failWith = new PaymentProviderError('idempotency', 'Keys for idempotent requests...');
    const conflict = await checkout({ tier: 'coffee' });
    expect(conflict.status).toBe(409);
    expect(ApiError.parse(conflict.body).error.code).toBe('CONFLICT');

    fake.failWith = new PaymentProviderError('provider', 'Stripe request failed', {
      cause: new Error('sk_test_secret leaked?'),
    });
    const down = await checkout({ tier: 'coffee' });
    expect(down.status).toBe(503);
    expect(ApiError.parse(down.body).error.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(down.body)).not.toContain('sk_test');
  });
});

describe('checkout rate limit', () => {
  it('blocks the 11th checkout from one IP within the window', async () => {
    const limited = await makeTestApp({
      rateLimitMax: 10_000,
      checkoutMax: 10,
      paymentsProvider: fake,
    });
    try {
      for (let i = 0; i < 10; i++) {
        const res = await request(limited.app)
          .post('/payments/checkout-session')
          .set('Idempotency-Key', newKey())
          .send({ tier: 'coffee' });
        expect(res.status).toBe(201);
      }
      const blocked = await request(limited.app)
        .post('/payments/checkout-session')
        .set('Idempotency-Key', newKey())
        .send({ tier: 'coffee' });
      expect(blocked.status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});

describe('orderIdFromIdempotencyKey', () => {
  it('is deterministic, unique per key, and a valid UUID', () => {
    const a = orderIdFromIdempotencyKey('key-aaaaaaaa');
    expect(orderIdFromIdempotencyKey('key-aaaaaaaa')).toBe(a);
    expect(orderIdFromIdempotencyKey('key-bbbbbbbb')).not.toBe(a);
    expect(z.uuid().safeParse(a).success).toBe(true);
  });
});

describe('POST /webhooks/stripe', () => {
  it('valid signature: 200 and the order is saved as paid', async () => {
    const { sessionId } = await createOrder();
    const event = completedEvent(sessionId);
    const res = await deliver(event);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true, duplicate: false });

    const [order] = await orderBySession(sessionId);
    expect(order?.status).toBe('paid');
    expect(order?.stripe_payment_intent_id).toBe(event.data.object.payment_intent);
  });

  it('bad signature: 400 and nothing is recorded', async () => {
    const { sessionId } = await createOrder();
    const event = completedEvent(sessionId);

    const wrongSecret = await deliver(event, { secret: 'whsec_not_the_real_secret' });
    expect(wrongSecret.status).toBe(400);
    expect(ApiError.parse(wrongSecret.body).error.message).toBe('Invalid Stripe signature');

    const tampered = await deliver(event, { tamper: true });
    expect(tampered.status).toBe(400);

    const unsigned = await request(ctx.app)
      .post('/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(event));
    expect(unsigned.status).toBe(400);

    const { rowCount } = await ctx.pool.query('SELECT 1 FROM stripe_events WHERE id = $1', [
      event.id,
    ]);
    expect(rowCount).toBe(0);
    expect((await orderBySession(sessionId))[0]?.status).toBe('pending');
  });

  it('same event delivered twice is processed once', async () => {
    const { sessionId } = await createOrder();
    const event = completedEvent(sessionId);

    const first = await deliver(event);
    expect(first.body).toEqual({ received: true, duplicate: false });

    // Reset the order so a second processing would be visible.
    await ctx.pool.query(`UPDATE orders SET status = 'pending' WHERE stripe_session_id = $1`, [
      sessionId,
    ]);

    const second = await deliver(event);
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ received: true, duplicate: true });
    expect((await orderBySession(sessionId))[0]?.status).toBe('pending'); // untouched
    const { rowCount } = await ctx.pool.query('SELECT 1 FROM stripe_events WHERE id = $1', [
      event.id,
    ]);
    expect(rowCount).toBe(1);
  });

  it('concurrent duplicate deliveries are processed once', async () => {
    const { sessionId } = await createOrder();
    const event = completedEvent(sessionId);
    const results = await Promise.all([deliver(event), deliver(event), deliver(event)]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(results.filter((r) => r.body.duplicate === false)).toHaveLength(1);
  });

  it('payment_intent.payment_failed marks a pending order failed', async () => {
    const { sessionId, orderId } = await createOrder();
    const res = await deliver(failedEvent(orderId));
    expect(res.status).toBe(200);
    expect((await orderBySession(sessionId))[0]?.status).toBe('failed');
  });

  it('a late payment_failed never downgrades a paid order', async () => {
    const { sessionId, orderId } = await createOrder();
    await deliver(completedEvent(sessionId));
    await deliver(failedEvent(orderId));
    expect((await orderBySession(sessionId))[0]?.status).toBe('paid');
  });

  it('records a completed session it did not create only if it carries one of our tiers', async () => {
    const known = `cs_test_t${rid()}`;
    await deliver(completedEvent(known, { metadata: { tier: 'sponsor' }, amount_total: 5000 }));
    expect((await orderBySession(known))[0]).toMatchObject({ status: 'paid', amount_cents: 5000 });

    const foreign = `cs_test_t${rid()}`;
    const res = await deliver(completedEvent(foreign, { metadata: { tier: 'yacht' } }));
    expect(res.status).toBe(200);
    expect(await orderBySession(foreign)).toHaveLength(0);
  });

  it('acknowledges and records unhandled event types without state changes', async () => {
    const { sessionId } = await createOrder();
    const res = await deliver({
      ...completedEvent(sessionId),
      type: 'checkout.session.expired',
    });
    expect(res.status).toBe(200);
    expect((await orderBySession(sessionId))[0]?.status).toBe('pending');
  });
});

describe('GET /payments/orders/recent', () => {
  it('returns an anonymized feed of paid/failed orders only', async () => {
    const paid = await createOrder('sponsor');
    await deliver(completedEvent(paid.sessionId, { amount_total: 5000 }));
    const pending = await createOrder('coffee');

    const res = await request(ctx.app).get('/payments/orders/recent?limit=50');
    expect(res.status).toBe(200);
    const items = z.array(PublicOrder).parse(res.body);
    expect(items.every((o) => o.status !== 'pending')).toBe(true);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain(paid.sessionId);
    expect(raw).not.toContain(paid.orderId);
    expect(raw).not.toContain(pending.sessionId);
  });

  it.each(['0', '51', 'ten'])('rejects limit=%s', async (limit) => {
    const res = await request(ctx.app).get(`/payments/orders/recent?limit=${limit}`);
    expect(res.status).toBe(400);
  });
});

describe('GET /lab/payments/timeline/:sessionId', () => {
  it('lists received events in order with the current order status', async () => {
    const { sessionId, orderId } = await createOrder();
    const failed = failedEvent(orderId);
    const completed = completedEvent(sessionId);
    await deliver(failed);
    await deliver(completed);

    const res = await request(ctx.app).get(`/lab/payments/timeline/${sessionId}`);
    expect(res.status).toBe(200);
    const body = PaymentTimeline.parse(res.body);
    expect(body.status).toBe('paid');
    expect(body.events.map((e) => e.stripeEventId)).toEqual([failed.id, completed.id]);
    expect(body.events.map((e) => e.type)).toEqual([
      'payment_intent.payment_failed',
      'checkout.session.completed',
    ]);
  });

  it('404 for an unknown session, 400 for a malformed id', async () => {
    expect((await request(ctx.app).get(`/lab/payments/timeline/cs_test_t${rid()}`)).status).toBe(
      404,
    );
    expect((await request(ctx.app).get('/lab/payments/timeline/not-a-session')).status).toBe(400);
  });
});

describe('Stripe config (test mode only)', () => {
  const base = {
    DATABASE_URL: 'postgres://u:p@localhost:5432/db',
    REDIS_URL: 'redis://:p@localhost:6379',
    CORS_ORIGINS: 'http://localhost:3000',
    JWT_SECRET: 'test-secret-that-is-at-least-32-chars-long',
    STRIPE_WEBHOOK_SECRET: 'whsec_x',
    STRIPE_SUCCESS_URL: 'http://localhost:3000/ok',
    STRIPE_CANCEL_URL: 'http://localhost:3000/cancel',
  };

  it.each(['sk_live_abc123', 'rk_live_abc123'])('refuses to boot with a live key (%s)', (key) => {
    expect(() => loadConfig({ ...base, STRIPE_SECRET_KEY: key })).toThrow(
      /STRIPE_SECRET_KEY: live Stripe keys are refused/,
    );
  });

  it('accepts test keys and rejects anything else', () => {
    expect(() => loadConfig({ ...base, STRIPE_SECRET_KEY: 'sk_test_abc' })).not.toThrow();
    expect(() => loadConfig({ ...base, STRIPE_SECRET_KEY: 'rk_test_abc' })).not.toThrow();
    expect(() => loadConfig({ ...base, STRIPE_SECRET_KEY: 'pk_test_abc' })).toThrow(/test key/);
    expect(() =>
      loadConfig({ ...base, STRIPE_SECRET_KEY: 'sk_test_abc', STRIPE_WEBHOOK_SECRET: 'nope' }),
    ).toThrow(/whsec_/);
  });

  it('simulated mode (default) needs no Stripe key; stripe mode requires one', () => {
    expect(loadConfig(base).stripe.mode).toBe('simulated');
    expect(() => loadConfig({ ...base, PAYMENTS_MODE: 'stripe' })).toThrow(
      /STRIPE_SECRET_KEY: required when PAYMENTS_MODE=stripe/,
    );
    expect(
      loadConfig({ ...base, PAYMENTS_MODE: 'stripe', STRIPE_SECRET_KEY: 'sk_test_a' }).stripe.mode,
    ).toBe('stripe');
  });

  it('refuses live keys even in simulated mode', () => {
    expect(() =>
      loadConfig({ ...base, PAYMENTS_MODE: 'simulated', STRIPE_SECRET_KEY: 'sk_live_abc' }),
    ).toThrow(/live Stripe keys are refused/);
  });
});
