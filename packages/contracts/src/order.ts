import { z } from 'zod';

/** Price tiers are defined server-side. The client sends only a tier id, never an amount. */
export const TIER_IDS = ['coffee', 'lunch', 'sponsor'] as const;
export const TierId = z.enum(TIER_IDS);
export type TierId = z.infer<typeof TierId>;

export const OrderStatus = z.enum(['pending', 'paid', 'failed']);
export type OrderStatus = z.infer<typeof OrderStatus>;

export const Currency = z.string().regex(/^[a-z]{3}$/, 'currency must be ISO 4217 lowercase');

export const Order = z.strictObject({
  id: z.uuid(),
  tier: TierId,
  amountCents: z.number().int().positive(),
  currency: Currency,
  status: OrderStatus,
  stripeSessionId: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Order = z.infer<typeof Order>;

/** Anonymized item for the public `GET /payments/orders/recent` feed. */
export const PublicOrder = Order.pick({
  tier: true,
  amountCents: true,
  currency: true,
  status: true,
  createdAt: true,
});
export type PublicOrder = z.infer<typeof PublicOrder>;

/** Body of `POST /payments/checkout-session`. Strict, so a client-supplied `amount` is rejected. */
export const CheckoutSessionRequest = z.strictObject({
  tier: TierId,
});
export type CheckoutSessionRequest = z.infer<typeof CheckoutSessionRequest>;

export const CheckoutSessionResponse = z.strictObject({
  sessionId: z.string().min(1),
  // https for Stripe; http allowed for the local simulated checkout (always our own server).
  url: z.url({ protocol: /^https?$/ }),
});
export type CheckoutSessionResponse = z.infer<typeof CheckoutSessionResponse>;

/** `GET /lab/payments/timeline/:sessionId`: webhook events received for one Checkout Session. */
export const PaymentTimeline = z.strictObject({
  sessionId: z.string().min(1),
  status: OrderStatus,
  events: z.array(
    z.strictObject({
      type: z.string().min(1),
      stripeEventId: z.string().min(1),
      receivedAt: z.iso.datetime(),
    }),
  ),
});
export type PaymentTimeline = z.infer<typeof PaymentTimeline>;

/** JSON answer of `POST /payments/simulated-checkout/:sessionId/complete` (simulated mode). */
export const SimulatedCheckoutResult = z.strictObject({
  eventId: z.string().min(1),
  eventType: z.string().min(1),
  deliveredTo: z.string().min(1),
  deliveryStatus: z.union([z.number().int(), z.string()]),
  duplicate: z.boolean().optional(),
  status: OrderStatus,
  returnUrl: z.url({ protocol: /^https?$/ }),
});
export type SimulatedCheckoutResult = z.infer<typeof SimulatedCheckoutResult>;

export const PaymentsMode = z.enum(['simulated', 'stripe']);
export type PaymentsMode = z.infer<typeof PaymentsMode>;

/** `GET /payments/tiers`: server-defined prices and whether checkout is real Stripe or simulated. */
export const PaymentsConfig = z.strictObject({
  mode: PaymentsMode,
  tiers: z.array(
    z.strictObject({
      id: TierId,
      name: z.string().min(1),
      description: z.string(),
      amountCents: z.number().int().positive(),
      currency: Currency,
    }),
  ),
});
export type PaymentsConfig = z.infer<typeof PaymentsConfig>;

/** `Idempotency-Key` header value, passed through to Stripe. */
export const IdempotencyKey = z
  .string()
  .min(8)
  .max(255)
  .regex(/^[A-Za-z0-9_-]+$/, 'idempotency key must be URL-safe');
