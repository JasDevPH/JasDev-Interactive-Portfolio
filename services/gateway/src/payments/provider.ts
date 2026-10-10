import Stripe from 'stripe';

import type { Tier } from './tiers.ts';

export type CheckoutSessionInput = {
  orderId: string;
  tier: Tier;
  successUrl: string;
  cancelUrl: string;
};

export class PaymentProviderError extends Error {
  readonly kind: 'idempotency' | 'provider';

  constructor(kind: 'idempotency' | 'provider', message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'PaymentProviderError';
    this.kind = kind;
  }
}

/** The slice of Stripe the gateway uses. Injected so tests can replace it. */
export type PaymentsProvider = {
  createCheckoutSession(
    input: CheckoutSessionInput,
    idempotencyKey: string,
  ): Promise<{ id: string; url: string }>;
  /** Verifies the Stripe-Signature header against the raw body. Throws if invalid. */
  constructWebhookEvent(rawBody: Buffer, signature: string, secret: string): Stripe.Event;
};

function withSessionIdPlaceholder(url: string): string {
  const u = new URL(url);
  // Stripe substitutes {CHECKOUT_SESSION_ID}; keep the braces unescaped.
  return `${u.origin}${u.pathname}${u.search ? `${u.search}&` : '?'}session_id={CHECKOUT_SESSION_ID}${u.hash}`;
}

export function createStripeProvider(secretKey: string): PaymentsProvider {
  const stripe = new Stripe(secretKey, {
    maxNetworkRetries: 2,
    timeout: 10_000,
    appInfo: { name: 'jasdev-gateway' },
  });

  return {
    async createCheckoutSession({ orderId, tier, successUrl, cancelUrl }, idempotencyKey) {
      const metadata = { order_id: orderId, tier: tier.id };
      try {
        const session = await stripe.checkout.sessions.create(
          {
            mode: 'payment',
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: tier.currency,
                  unit_amount: tier.amountCents,
                  product_data: { name: tier.name, description: tier.description },
                },
              },
            ],
            client_reference_id: orderId,
            metadata,
            payment_intent_data: { metadata },
            success_url: withSessionIdPlaceholder(successUrl),
            cancel_url: cancelUrl,
          },
          { idempotencyKey },
        );
        if (!session.url) throw new Error('Stripe returned a session without a URL');
        return { id: session.id, url: session.url };
      } catch (err) {
        if (err instanceof Stripe.errors.StripeIdempotencyError) {
          throw new PaymentProviderError('idempotency', err.message, { cause: err });
        }
        throw new PaymentProviderError('provider', 'Stripe request failed', { cause: err });
      }
    },

    constructWebhookEvent(rawBody, signature, secret) {
      return stripe.webhooks.constructEvent(rawBody, signature, secret);
    },
  };
}
