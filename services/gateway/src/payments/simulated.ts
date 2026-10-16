import { createHash, randomBytes } from 'node:crypto';

import express, { Router, type Request } from 'express';
import type { Logger } from 'pino';
import Stripe from 'stripe';
import { z } from 'zod';

import { HttpError } from '../lib/errors.ts';
import { PaymentProviderError, type PaymentsProvider } from './provider.ts';
import type { PaymentsService } from './service.ts';
import { TIERS } from './tiers.ts';

/**
 * "Simulated Stripe": used when there is no Stripe account. Sessions are created locally and
 * paid on a test checkout page served by the gateway. Paying sends a Stripe-format event,
 * signed exactly like Stripe signs webhooks, to the normal /webhooks/stripe endpoint
 * (optionally through Webhook Relay). Nothing about webhook verification or processing is
 * simulated: the same code path handles real and simulated events.
 */

// Only used for its offline webhook helpers (constructEvent / generateTestHeaderString).
const stripeOffline = new Stripe('sk_test_offline_helpers_only');

const SIM_SESSION_RE = /^cs_test_sim[a-f0-9]{24}$/;

export function simulatedSessionId(idempotencyKey: string): string {
  return `cs_test_sim${createHash('sha256').update(`session:${idempotencyKey}`).digest('hex').slice(0, 24)}`;
}

export function createSimulatedProvider({ publicUrl }: { publicUrl: string }): PaymentsProvider {
  // Mirrors Stripe's idempotency: same key + same params replays; different params conflict.
  const seen = new Map<string, string>();
  const base = publicUrl.replace(/\/+$/, '');

  return {
    async createCheckoutSession({ orderId, tier }, idempotencyKey) {
      const fingerprint = `${orderId}:${tier.id}`;
      const previous = seen.get(idempotencyKey);
      if (previous && previous !== fingerprint) {
        throw new PaymentProviderError(
          'idempotency',
          'Keys for idempotent requests can only be used with the same parameters',
        );
      }
      seen.set(idempotencyKey, fingerprint);
      const id = simulatedSessionId(idempotencyKey);
      return { id, url: `${base}/payments/simulated-checkout/${id}` };
    },
    constructWebhookEvent(rawBody, signature, secret) {
      return stripeOffline.webhooks.constructEvent(rawBody, signature, secret);
    },
  };
}

type SimOrder = NonNullable<Awaited<ReturnType<PaymentsService['orderForSession']>>>;

function buildEvent(order: SimOrder, outcome: 'paid' | 'declined') {
  const now = Math.floor(Date.now() / 1000);
  const rand = () => randomBytes(8).toString('hex');
  const metadata = { order_id: order.id, tier: order.tier };
  if (outcome === 'paid') {
    return {
      id: `evt_sim_${rand()}`,
      object: 'event',
      type: 'checkout.session.completed',
      created: now,
      livemode: false,
      data: {
        object: {
          id: order.stripeSessionId,
          object: 'checkout.session',
          payment_status: 'paid',
          status: 'complete',
          payment_intent: `pi_sim_${rand()}`,
          amount_total: order.amountCents,
          currency: order.currency,
          metadata,
        },
      },
    };
  }
  return {
    id: `evt_sim_${rand()}`,
    object: 'event',
    type: 'payment_intent.payment_failed',
    created: now,
    livemode: false,
    data: {
      object: {
        id: `pi_sim_${rand()}`,
        object: 'payment_intent',
        amount: order.amountCents,
        currency: order.currency,
        last_payment_error: { code: 'card_declined', message: 'Your card was declined.' },
        metadata,
      },
    },
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>
<style>
  :root{color-scheme:light dark;--bg:#f6f7f9;--card:#fff;--fg:#111827;--muted:#6b7280;--accent:#635bff;--line:#e5e7eb}
  @media (prefers-color-scheme:dark){:root{--bg:#0b0d12;--card:#151821;--fg:#e5e7eb;--muted:#9ca3af;--line:#262b36}}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif;padding:16px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:28px;max-width:420px;width:100%}
  .badge{display:inline-block;font-size:12px;font-weight:600;padding:2px 10px;border-radius:999px;background:#fef3c7;color:#92400e}
  h1{font-size:20px;margin:12px 0 4px}.muted{color:var(--muted);font-size:14px}.amount{font-size:32px;font-weight:700;margin:16px 0}
  button{width:100%;padding:12px;border-radius:10px;border:1px solid var(--line);font:inherit;font-weight:600;cursor:pointer;margin-top:10px;background:var(--card);color:var(--fg)}
  button.primary{background:var(--accent);border-color:var(--accent);color:#fff}
  code{font-size:13px;word-break:break-all}a{color:var(--accent)}
</style></head><body><main class="card">${body}</main></body></html>`;
}

const Outcome = z.object({ outcome: z.enum(['paid', 'declined', 'resend']) });

/**
 * Test checkout page + the endpoint its buttons post to. Mounted only in simulated mode.
 * Delivery goes to SIMULATED_WEBHOOK_URL (trusted config, e.g. Webhook Relay) or straight back
 * to this process over loopback. The target is never derived from request headers (no SSRF).
 */
export function simulatedCheckoutRouter({
  payments,
  webhookSecret,
  webhookUrl,
  successUrl,
  cancelUrl,
  logger,
}: {
  payments: PaymentsService;
  webhookSecret: string;
  webhookUrl: string | undefined;
  successUrl: string;
  cancelUrl: string;
  logger: Logger;
}): Router {
  const router = Router();
  // Last event delivered per session, so "Resend" replays the identical event id.
  const lastEvent = new Map<string, string>();

  async function loadOrder(req: Request): Promise<SimOrder> {
    const sessionId = req.params.sessionId;
    if (typeof sessionId !== 'string' || !SIM_SESSION_RE.test(sessionId)) {
      throw new HttpError('NOT_FOUND', 'Unknown checkout session');
    }
    const order = await payments.orderForSession(sessionId);
    if (!order) throw new HttpError('NOT_FOUND', 'Unknown checkout session');
    return order;
  }

  async function deliver(
    req: Request,
    payload: string,
  ): Promise<{ target: string; status: number | string; duplicate?: boolean }> {
    const target = webhookUrl ?? `http://127.0.0.1:${req.socket.localPort}/webhooks/stripe`;
    const signature = stripeOffline.webhooks.generateTestHeaderString({
      payload,
      secret: webhookSecret,
    });
    try {
      const res = await fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
        body: payload,
        signal: AbortSignal.timeout(10_000),
      });
      // The gateway answers { received, duplicate }; a relay may answer with its own body.
      const body = (await res.json().catch(() => ({}))) as { duplicate?: unknown };
      return {
        target: webhookUrl ? 'Webhook Relay' : 'gateway (loopback)',
        status: res.status,
        ...(typeof body.duplicate === 'boolean' ? { duplicate: body.duplicate } : {}),
      };
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'simulated webhook delivery failed');
      return { target: webhookUrl ? 'Webhook Relay' : 'gateway (loopback)', status: 'unreachable' };
    }
  }

  router.get('/payments/simulated-checkout/:sessionId', async (req, res) => {
    const order = await loadOrder(req);
    const tier = TIERS[order.tier as keyof typeof TIERS];
    const amount = `$${(order.amountCents / 100).toFixed(2)}`;
    const action = `/payments/simulated-checkout/${order.stripeSessionId}/complete`;
    res.setHeader('Cache-Control', 'no-store');
    // helmet's Referrer-Policy: no-referrer makes browsers send `Origin: null` on form POSTs,
    // which the CORS allowlist rejects. same-origin keeps the real Origin on our own forms
    // and still sends nothing cross-site.
    res.setHeader('Referrer-Policy', 'same-origin');
    res.type('html').send(
      page(
        'Simulated checkout',
        `<span class="badge">SIMULATED STRIPE · TEST MODE · NO REAL PAYMENT</span>
<h1>${escapeHtml(tier?.name ?? order.tier)}</h1>
<p class="muted">${escapeHtml(tier?.description ?? '')}</p>
<div class="amount">${amount} <span class="muted">${escapeHtml(order.currency.toUpperCase())}</span></div>
<p class="muted">Status: <strong>${order.status}</strong></p>
<form method="post" action="${action}"><input type="hidden" name="outcome" value="paid">
<button class="primary" type="submit">Pay with 4242 4242 4242 4242</button></form>
<form method="post" action="${action}"><input type="hidden" name="outcome" value="declined">
<button type="submit">Decline with 4000 0000 0000 0002</button></form>
<p class="muted" style="margin-top:16px"><a href="${escapeHtml(cancelUrl)}">Cancel and return</a></p>`,
      ),
    );
  });

  router.post(
    '/payments/simulated-checkout/:sessionId/complete',
    express.urlencoded({ extended: false, limit: '1kb' }),
    async (req, res) => {
      const order = await loadOrder(req);
      const parsed = Outcome.safeParse(req.body);
      if (!parsed.success)
        throw new HttpError('VALIDATION_ERROR', 'outcome must be paid, declined or resend');

      let payload: string;
      if (parsed.data.outcome === 'resend') {
        const previous = lastEvent.get(order.stripeSessionId);
        if (!previous) throw new HttpError('NOT_FOUND', 'Nothing to resend for this session yet');
        payload = previous;
      } else {
        payload = JSON.stringify(buildEvent(order, parsed.data.outcome));
        lastEvent.set(order.stripeSessionId, payload);
      }
      const event = JSON.parse(payload) as { id: string; type: string };
      const delivery = await deliver(req, payload);
      logger.info({ eventId: event.id, type: event.type, ...delivery }, 'simulated webhook sent');

      const after = (await payments.orderForSession(order.stripeSessionId)) ?? order;
      const action = `/payments/simulated-checkout/${order.stripeSessionId}/complete`;
      // Always return to the success page: it polls the timeline and shows paid/failed/pending.
      // (Through Webhook Relay delivery is asynchronous, so the order may still be pending
      // at this instant; deciding the destination here would send paid orders to "cancel".)
      const backUrl = `${successUrl}${successUrl.includes('?') ? '&' : '?'}session_id=${encodeURIComponent(order.stripeSessionId)}`;
      res.setHeader('Cache-Control', 'no-store');
      // The site's in-page checkout modal asks for JSON; the hosted page below is the no-JS path.
      if (req.accepts(['html', 'json']) === 'json') {
        res.json({
          eventId: event.id,
          eventType: event.type,
          deliveredTo: delivery.target,
          deliveryStatus: delivery.status,
          ...(delivery.duplicate !== undefined ? { duplicate: delivery.duplicate } : {}),
          status: after.status,
          returnUrl: backUrl,
        });
        return;
      }
      // Same reason as the checkout page: the Resend form must carry the real Origin.
      res.setHeader('Referrer-Policy', 'same-origin');
      res.type('html').send(
        page(
          'Simulated webhook sent',
          `<span class="badge">SIMULATED STRIPE · TEST MODE</span>
<h1>Webhook sent</h1>
<p class="muted">Event <code>${escapeHtml(event.type)}</code><br><code>${escapeHtml(event.id)}</code></p>
<p class="muted">Delivered to ${escapeHtml(delivery.target)}: <strong>${escapeHtml(String(delivery.status))}</strong>${delivery.duplicate ? ' (duplicate, ignored by the gateway)' : ''}<br>
Order status when sent: <strong>${after.status}</strong> <span class="muted">(asynchronous delivery may still be in flight)</span></p>
<form method="post" action="${action}"><input type="hidden" name="outcome" value="resend">
<button type="submit">Resend the same event (idempotency test)</button></form>
<p class="muted" style="margin-top:16px"><a href="${escapeHtml(backUrl)}">Return to the site</a></p>`,
        ),
      );
    },
  );

  return router;
}
