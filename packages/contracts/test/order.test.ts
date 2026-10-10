import { describe, expect, it } from 'vitest';

import {
  CheckoutSessionRequest,
  CheckoutSessionResponse,
  IdempotencyKey,
  Order,
  PublicOrder,
} from '../src/index.ts';

const validOrder = {
  id: '3f2b8c1e-4d5a-4f6b-9c7d-8e9f0a1b2c3d',
  tier: 'coffee',
  amountCents: 500,
  currency: 'usd',
  status: 'paid',
  stripeSessionId: 'cs_test_a1b2c3',
  createdAt: '2026-10-10T00:00:00.000Z',
  updatedAt: '2026-10-10T00:00:05.000Z',
};

describe('Order', () => {
  it('accepts a valid order', () => {
    expect(Order.parse(validOrder)).toEqual(validOrder);
  });

  it.each([
    ['zero amount', { amountCents: 0 }],
    ['fractional cents', { amountCents: 4.99 }],
    ['uppercase currency', { currency: 'USD' }],
    ['unknown status', { status: 'refunded' }],
    ['unknown tier', { tier: 'yacht' }],
    ['non-uuid id', { id: '42' }],
  ])('rejects %s', (_label, override) => {
    expect(Order.safeParse({ ...validOrder, ...override }).success).toBe(false);
  });
});

describe('PublicOrder', () => {
  it('accepts the anonymized feed item', () => {
    const { tier, amountCents, currency, status, createdAt } = validOrder;
    const item = { tier, amountCents, currency, status, createdAt };
    expect(PublicOrder.parse(item)).toEqual(item);
  });

  it('rejects items that leak the id or Stripe session', () => {
    expect(PublicOrder.safeParse(validOrder).success).toBe(false);
  });
});

describe('CheckoutSessionRequest', () => {
  it('accepts a tier id', () => {
    expect(CheckoutSessionRequest.parse({ tier: 'lunch' })).toEqual({ tier: 'lunch' });
  });

  it('rejects a client-supplied amount (never trust client prices)', () => {
    expect(CheckoutSessionRequest.safeParse({ tier: 'coffee', amount: 1 }).success).toBe(false);
    expect(CheckoutSessionRequest.safeParse({ amountCents: 1 }).success).toBe(false);
  });
});

describe('CheckoutSessionResponse', () => {
  it('requires a web (http/https) Checkout URL', () => {
    const ok = { sessionId: 'cs_test_1', url: 'https://checkout.stripe.com/c/pay/cs_test_1' };
    expect(CheckoutSessionResponse.parse(ok)).toEqual(ok);
    const local = 'http://localhost:4000/payments/simulated-checkout/cs_test_sim0123';
    expect(CheckoutSessionResponse.safeParse({ ...ok, url: local }).success).toBe(true);
    for (const bad of ['javascript:alert(1)', 'ftp://x.example/a', 'not a url']) {
      expect(CheckoutSessionResponse.safeParse({ ...ok, url: bad }).success).toBe(false);
    }
  });
});

describe('IdempotencyKey', () => {
  it('accepts URL-safe keys and rejects short or unsafe ones', () => {
    expect(IdempotencyKey.safeParse('3f2b8c1e-4d5a-4f6b').success).toBe(true);
    expect(IdempotencyKey.safeParse('short').success).toBe(false);
    expect(IdempotencyKey.safeParse('has spaces in it').success).toBe(false);
  });
});
