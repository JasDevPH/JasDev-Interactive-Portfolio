import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import { createAuthService } from './auth/service.ts';
import type { Config } from './config/env.ts';
import { createDb } from './db/client.ts';
import { createContactMailer } from './email/contactMail.ts';
import { createResendClient } from './email/resend.ts';
import { createTokenService } from './lib/tokens.ts';
import { corsAllowlist } from './middleware/cors.ts';
import { rejectBrotliBodies } from './middleware/encoding.ts';
import { errorHandler, notFound } from './middleware/errors.ts';
import { rateLimit } from './middleware/rateLimit.ts';
import { requireHuman } from './middleware/turnstile.ts';
import { getRequestId, requestContext } from './middleware/requestContext.ts';
import { requireAuth } from './middleware/requireAuth.ts';
import { createStripeProvider, type PaymentsProvider } from './payments/provider.ts';
import { createPaymentsService } from './payments/service.ts';
import { createSimulatedProvider, simulatedCheckoutRouter } from './payments/simulated.ts';
import { authRouter, loginLimitKey } from './routes/auth.ts';
import { requireRole } from './middleware/requireRole.ts';
import { adminRouter } from './routes/admin.ts';
import { adminInboxRouter } from './routes/adminInbox.ts';
import { benchRouter } from './routes/bench.ts';
import { clientIp, contactRouter } from './routes/contact.ts';
import { labDemosRouter, labRateLimitRouter } from './routes/labDemos.ts';
import { healthRouter } from './routes/health.ts';
import { labRouter } from './routes/lab.ts';
import { paymentsRouter, stripeWebhookRouter } from './routes/payments.ts';
import { resendWebhookRouter } from './routes/resendWebhook.ts';

export type AppDeps = {
  config: Config;
  logger: Logger;
  pool: pg.Pool;
  redis: Redis;
  /** Stripe access; defaults to the real SDK. Tests inject a fake. */
  paymentsProvider?: PaymentsProvider;
};

/** Builds the Express app. Dependencies are injected so tests can supply their own. */
export function createApp({
  config,
  logger,
  pool,
  redis,
  paymentsProvider = config.stripe.mode === 'stripe'
    ? createStripeProvider(config.stripe.secretKey)
    : createSimulatedProvider({ publicUrl: config.stripe.gatewayPublicUrl }),
}: AppDeps): Express {
  const db = createDb(pool);
  const tokens = createTokenService({
    secret: config.auth.jwtSecret,
    accessTtlSeconds: config.auth.accessTtlSeconds,
  });
  const auth = createAuthService({ db, tokens, refreshTtlDays: config.auth.refreshTtlDays });
  const authenticate = requireAuth(tokens, auth);
  const payments = createPaymentsService({
    db,
    provider: paymentsProvider,
    logger,
    successUrl: config.stripe.successUrl,
    cancelUrl: config.stripe.cancelUrl,
  });

  const resend = config.email
    ? createResendClient({ apiKey: config.email.apiKey, apiUrl: config.email.apiUrl })
    : undefined;
  const mailer =
    resend && config.email
      ? createContactMailer({ resend, email: config.email, logger })
      : undefined;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(requestContext());
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => getRequestId(res as express.Response),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet());
  // The gateway's own origin is allowed too: the simulated checkout page posts back to it.
  app.use(corsAllowlist([...config.corsOrigins, config.stripe.gatewayPublicUrl]));
  // Before every body parser, the webhook routers' raw parsers included.
  app.use(rejectBrotliBodies);

  // Stripe webhooks need the raw body for signature checks, so this router sits before the
  // JSON parser. It also skips the general rate limiter: authenticity comes from the
  // signature, and throttling Stripe would only cause retries.
  app.use(
    stripeWebhookRouter({
      payments,
      provider: paymentsProvider,
      webhookSecret: config.stripe.webhookSecret,
      logger,
    }),
  );

  // Same reason (raw body for the Svix signature): before the JSON parser.
  if (config.email && mailer) {
    app.use(resendWebhookRouter({ email: config.email, mailer, logger }));
  }

  app.use(express.json({ limit: config.jsonBodyLimit }));

  // Probes are exempt from rate limiting (orchestrators poll them constantly).
  app.use(healthRouter({ pool, redis }));

  // Lab rate-limit demo: own 20/min bucket, mounted before the global limiter on purpose.
  app.use(
    labRateLimitRouter({
      limiter: rateLimit({
        redis,
        logger,
        windowSeconds: 60,
        max: 20,
        keyPrefix: `${config.rateLimit.keyPrefix}:lab-demo`,
      }),
    }),
  );

  app.use(rateLimit({ redis, logger, ...config.rateLimit }));

  // Turnstile on the three public write endpoints that create rows or send email.
  const human = requireHuman({
    secret: config.turnstileSecret,
    logger,
    remoteIp: (req) => clientIp(req, config.contact.webServiceKey),
  });
  app.post(['/auth/register', '/contact', '/payments/checkout-session'], human);

  app.use(benchRouter());
  app.use(
    authRouter({
      auth,
      tokens,
      requireAuth: authenticate,
      // Credential endpoints fail closed: a Redis outage must not unthrottle brute force.
      loginLimiter: rateLimit({
        redis,
        logger,
        ...config.auth.loginRateLimit,
        keyPrefix: `${config.rateLimit.keyPrefix}:login`,
        key: loginLimitKey,
        failClosed: true,
      }),
      theftLimiter: rateLimit({
        redis,
        logger,
        windowSeconds: 600,
        max: 10,
        keyPrefix: `${config.rateLimit.keyPrefix}:lab-theft`,
        failClosed: true,
      }),
      registerLimiter: rateLimit({
        redis,
        logger,
        ...config.auth.registerRateLimit,
        keyPrefix: `${config.rateLimit.keyPrefix}:register`,
        failClosed: true,
      }),
      cookie: {
        domain: config.auth.cookieDomain,
        sameSite: config.auth.cookieSameSite,
        partitioned: config.auth.cookiePartitioned,
      },
      refreshTtlDays: config.auth.refreshTtlDays,
    }),
  );
  app.use(labRouter({ requireAuth: authenticate }));
  app.use(
    adminRouter({
      db,
      logger,
      adminOnly: [authenticate, requireRole('admin')],
      catalogUrl: config.catalog.url,
      catalogServiceKey: config.catalog.serviceKey,
      webRevalidateUrl: config.webRevalidateUrl,
      webServiceKey: config.contact.webServiceKey,
    }),
  );
  app.use(
    adminInboxRouter({
      db,
      logger,
      adminOnly: [authenticate, requireRole('admin')],
      resend,
      email: config.email,
    }),
  );
  app.use(
    labDemosRouter({
      pool,
      redis,
      logger,
      catalogUrl: config.catalog.url,
      catalogServiceKey: config.catalog.serviceKey,
      invalidateLimiter: rateLimit({
        redis,
        logger,
        windowSeconds: 60,
        max: 10,
        keyPrefix: `${config.rateLimit.keyPrefix}:lab-invalidate`,
      }),
    }),
  );
  app.use(
    contactRouter({
      db,
      logger,
      // Fails closed: an outage must not unthrottle the form.
      limiter: rateLimit({
        redis,
        logger,
        ...config.contact.rateLimit,
        keyPrefix: `${config.rateLimit.keyPrefix}:contact`,
        key: (req) => clientIp(req, config.contact.webServiceKey),
        failClosed: true,
      }),
      webServiceKey: config.contact.webServiceKey,
      ipHashSecret: config.auth.jwtSecret,
      mailer,
    }),
  );
  app.use(
    paymentsRouter({
      payments,
      checkoutLimiter: rateLimit({
        redis,
        logger,
        ...config.stripe.checkoutRateLimit,
        keyPrefix: `${config.rateLimit.keyPrefix}:checkout`,
      }),
      mode: config.stripe.mode,
    }),
  );
  if (config.stripe.mode === 'simulated') {
    app.use(
      simulatedCheckoutRouter({
        payments,
        webhookSecret: config.stripe.webhookSecret,
        webhookUrl: config.stripe.simulatedWebhookUrl,
        successUrl: config.stripe.successUrl,
        cancelUrl: config.stripe.cancelUrl,
        logger,
      }),
    );
  }

  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
