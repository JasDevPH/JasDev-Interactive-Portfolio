import {
  CheckoutSessionRequest,
  HEADERS,
  IdempotencyKey,
  type PaymentsConfig,
  type PaymentsMode,
} from '@jasdev/contracts';
import express, { Router, type RequestHandler } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';

import { HttpError } from '../lib/errors.ts';
import type { PaymentsProvider } from '../payments/provider.ts';
import type { PaymentsService } from '../payments/service.ts';
import { TIERS } from '../payments/tiers.ts';

const RecentQuery = z.strictObject({
  limit: z
    .string()
    .regex(/^\d{1,2}$/, 'limit must be an integer')
    .transform(Number)
    .pipe(z.number().int().min(1).max(50))
    .optional(),
});

const SessionId = z
  .string()
  .regex(/^cs_test_[A-Za-z0-9]+$/)
  .max(255);

function validationError(error: z.ZodError, fallback: string): HttpError {
  const issue = error.issues[0];
  return new HttpError(
    'VALIDATION_ERROR',
    `${issue?.path.join('.') || fallback}: ${issue?.message ?? 'invalid'}`,
  );
}

export function paymentsRouter({
  payments,
  checkoutLimiter,
  mode,
}: {
  payments: PaymentsService;
  checkoutLimiter: RequestHandler;
  mode: PaymentsMode;
}): Router {
  const router = Router();

  router.get('/payments/tiers', (_req, res) => {
    const body: PaymentsConfig = {
      mode,
      tiers: Object.values(TIERS).map(({ id, name, description, amountCents, currency }) => ({
        id,
        name,
        description,
        amountCents,
        currency,
      })),
    };
    res.json(body);
  });

  router.post('/payments/checkout-session', checkoutLimiter, async (req, res) => {
    const key = IdempotencyKey.safeParse(req.get(HEADERS.idempotencyKey));
    if (!key.success) {
      throw new HttpError(
        'VALIDATION_ERROR',
        `${HEADERS.idempotencyKey} header is required (8-255 URL-safe characters)`,
      );
    }
    // Strict schema: only { tier }. Any client-supplied amount/price is rejected outright.
    const body = CheckoutSessionRequest.safeParse(req.body);
    if (!body.success) throw validationError(body.error, 'body');

    const session = await payments.createCheckout(body.data.tier, key.data);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(session);
  });

  router.get('/payments/orders/recent', async (req, res) => {
    const q = RecentQuery.safeParse(req.query);
    if (!q.success) throw validationError(q.error, 'query');
    res.json(await payments.recentOrders(q.data.limit ?? 10));
  });

  router.get('/lab/payments/timeline/:sessionId', async (req, res) => {
    const id = SessionId.safeParse(req.params.sessionId);
    if (!id.success)
      throw new HttpError('VALIDATION_ERROR', 'sessionId: invalid Checkout Session id');
    const timeline = await payments.timeline(id.data);
    if (!timeline) throw new HttpError('NOT_FOUND', 'No order for this Checkout Session');
    res.json(timeline);
  });

  return router;
}

/**
 * Stripe webhook receiver. Mounted BEFORE the JSON body parser: the signature is computed
 * over the exact raw bytes, so the body must reach constructEvent unparsed.
 */
export function stripeWebhookRouter({
  payments,
  provider,
  webhookSecret,
  logger,
}: {
  payments: PaymentsService;
  provider: PaymentsProvider;
  webhookSecret: string;
  logger: Logger;
}): Router {
  const router = Router();

  router.post(
    '/webhooks/stripe',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res) => {
      const signature = req.get('stripe-signature');
      if (!signature || !Buffer.isBuffer(req.body)) {
        throw new HttpError('BAD_REQUEST', 'Missing Stripe signature or body');
      }

      let event;
      try {
        event = provider.constructWebhookEvent(req.body, signature, webhookSecret);
      } catch (err) {
        logger.warn({ err: (err as Error).message }, 'stripe signature verification failed');
        throw new HttpError('BAD_REQUEST', 'Invalid Stripe signature');
      }
      logger.info({ eventId: event.id, type: event.type }, 'signature verified');

      const { duplicate } = await payments.handleEvent(event);
      if (duplicate) logger.info({ eventId: event.id }, 'duplicate stripe event ignored');
      res.json({ received: true, duplicate });
    },
  );

  return router;
}
