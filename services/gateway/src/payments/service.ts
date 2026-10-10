import { createHash, randomUUID } from 'node:crypto';

import {
  TierId,
  type OrderStatus,
  type PaymentTimeline,
  type PublicOrder,
} from '@jasdev/contracts';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Logger } from 'pino';
import type Stripe from 'stripe';

import type { Db } from '../db/client.ts';
import { orders, stripeEvents } from '../db/schema.ts';
import { HttpError } from '../lib/errors.ts';
import { PaymentProviderError, type PaymentsProvider } from './provider.ts';
import { TIERS } from './tiers.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Deterministic order id from the client's Idempotency-Key (UUIDv8 layout over SHA-256).
 * A retried request yields the same id, so the Stripe call has identical parameters and
 * Stripe's idempotency replays the original session instead of creating a second one.
 */
export function orderIdFromIdempotencyKey(key: string): string {
  const h = createHash('sha256').update(`order:${key}`).digest('hex');
  const variant = ((parseInt(h.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createPaymentsService({
  db,
  provider,
  logger,
  successUrl,
  cancelUrl,
}: {
  db: Db;
  provider: PaymentsProvider;
  logger: Logger;
  successUrl: string;
  cancelUrl: string;
}) {
  async function markPaid(tx: Tx, session: Stripe.Checkout.Session): Promise<void> {
    if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
      return; // async payment methods complete later; nothing to record yet
    }
    const paymentIntentId =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : (session.payment_intent?.id ?? null);

    const updated = await tx
      .update(orders)
      .set({ status: 'paid', stripePaymentIntentId: paymentIntentId, updatedAt: new Date() })
      .where(eq(orders.stripeSessionId, session.id))
      .returning({ id: orders.id });
    if (updated.length) return;

    // Session created outside this API (e.g. replayed from the Dashboard): record it from the
    // signed event, but only for one of our tiers.
    const tier = TierId.safeParse(session.metadata?.tier);
    if (!tier.success || session.amount_total === null || !session.currency) {
      logger.warn({ sessionId: session.id }, 'completed session has no matching order, ignored');
      return;
    }
    const metaOrderId = session.metadata?.order_id;
    await tx
      .insert(orders)
      .values({
        id: metaOrderId && UUID_RE.test(metaOrderId) ? metaOrderId : randomUUID(),
        tier: tier.data,
        amountCents: session.amount_total,
        currency: session.currency,
        status: 'paid',
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
      })
      .onConflictDoNothing();
  }

  async function orderForPaymentIntent(tx: Tx, pi: Stripe.PaymentIntent) {
    const orderId = pi.metadata?.order_id;
    if (!orderId || !UUID_RE.test(orderId)) return undefined;
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    return order;
  }

  return {
    async createCheckout(
      tierId: TierId,
      idempotencyKey: string,
    ): Promise<{ sessionId: string; url: string }> {
      const tier = TIERS[tierId];
      const orderId = orderIdFromIdempotencyKey(idempotencyKey);
      let session: { id: string; url: string };
      try {
        session = await provider.createCheckoutSession(
          { orderId, tier, successUrl, cancelUrl },
          idempotencyKey,
        );
      } catch (err) {
        if (err instanceof PaymentProviderError && err.kind === 'idempotency') {
          throw new HttpError(
            'CONFLICT',
            'Idempotency-Key was already used with different parameters',
          );
        }
        logger.error({ err }, 'checkout session creation failed');
        throw new HttpError('SERVICE_UNAVAILABLE', 'Payment provider unavailable, try again');
      }

      await db
        .insert(orders)
        .values({
          id: orderId,
          tier: tier.id,
          amountCents: tier.amountCents,
          currency: tier.currency,
          stripeSessionId: session.id,
        })
        .onConflictDoNothing();
      return { sessionId: session.id, url: session.url };
    },

    /**
     * Process a verified webhook event exactly once. The event id is inserted first; if it
     * already exists the delivery is a duplicate and nothing else runs. Everything happens in
     * one transaction, so a failure rolls back the event row and Stripe's retry reprocesses it.
     */
    async handleEvent(event: Stripe.Event): Promise<{ duplicate: boolean }> {
      return db.transaction(async (tx) => {
        let sessionId: string | null = null;
        let paymentIntentOrder: Awaited<ReturnType<typeof orderForPaymentIntent>>;

        if (event.type.startsWith('checkout.session.')) {
          sessionId = (event.data.object as Stripe.Checkout.Session).id;
        } else if (event.type.startsWith('payment_intent.')) {
          paymentIntentOrder = await orderForPaymentIntent(
            tx,
            event.data.object as Stripe.PaymentIntent,
          );
          sessionId = paymentIntentOrder?.stripeSessionId ?? null;
        }

        const inserted = await tx
          .insert(stripeEvents)
          .values({ id: event.id, type: event.type, stripeSessionId: sessionId })
          .onConflictDoNothing()
          .returning({ id: stripeEvents.id });
        if (!inserted.length) return { duplicate: true };

        switch (event.type) {
          case 'checkout.session.completed':
            await markPaid(tx, event.data.object);
            break;
          case 'payment_intent.payment_failed': {
            const pi = event.data.object;
            if (paymentIntentOrder) {
              // Never downgrade a paid order: events can arrive out of order.
              await tx
                .update(orders)
                .set({ status: 'failed', stripePaymentIntentId: pi.id, updatedAt: new Date() })
                .where(and(eq(orders.id, paymentIntentOrder.id), eq(orders.status, 'pending')));
            }
            break;
          }
          default:
            // Recorded for the timeline; no state change.
            break;
        }
        return { duplicate: false };
      });
    },

    async recentOrders(limit: number): Promise<PublicOrder[]> {
      const rows = await db
        .select({
          tier: orders.tier,
          amountCents: orders.amountCents,
          currency: orders.currency,
          status: orders.status,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .where(inArray(orders.status, ['paid', 'failed']))
        .orderBy(desc(orders.createdAt))
        .limit(limit);
      return rows.map((r) => ({
        tier: TierId.parse(r.tier),
        amountCents: r.amountCents,
        currency: r.currency,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      }));
    },

    async timeline(sessionId: string): Promise<PaymentTimeline | undefined> {
      const [order] = await db
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.stripeSessionId, sessionId))
        .limit(1);
      if (!order) return undefined;
      const events = await db
        .select({
          id: stripeEvents.id,
          type: stripeEvents.type,
          receivedAt: stripeEvents.receivedAt,
        })
        .from(stripeEvents)
        .where(eq(stripeEvents.stripeSessionId, sessionId))
        .orderBy(asc(stripeEvents.receivedAt));
      return {
        sessionId,
        status: order.status as OrderStatus,
        events: events.map((e) => ({
          type: e.type,
          stripeEventId: e.id,
          receivedAt: e.receivedAt.toISOString(),
        })),
      };
    },

    async orderForSession(sessionId: string) {
      const [order] = await db
        .select()
        .from(orders)
        .where(eq(orders.stripeSessionId, sessionId))
        .limit(1);
      return order;
    },
  };
}

export type PaymentsService = ReturnType<typeof createPaymentsService>;
