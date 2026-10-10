import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import { createAuthService } from './auth/service.ts';
import type { Config } from './config/env.ts';
import { createDb } from './db/client.ts';
import { createTokenService } from './lib/tokens.ts';
import { corsAllowlist } from './middleware/cors.ts';
import { errorHandler, notFound } from './middleware/errors.ts';
import { rateLimit } from './middleware/rateLimit.ts';
import { getRequestId, requestContext } from './middleware/requestContext.ts';
import { requireAuth } from './middleware/requireAuth.ts';
import { authRouter, loginLimitKey } from './routes/auth.ts';
import { benchRouter } from './routes/bench.ts';
import { healthRouter } from './routes/health.ts';
import { labRouter } from './routes/lab.ts';

export type AppDeps = {
  config: Config;
  logger: Logger;
  pool: pg.Pool;
  redis: Redis;
};

/** Builds the Express app. Dependencies are injected so tests can supply their own. */
export function createApp({ config, logger, pool, redis }: AppDeps): Express {
  const db = createDb(pool);
  const tokens = createTokenService({
    secret: config.auth.jwtSecret,
    accessTtlSeconds: config.auth.accessTtlSeconds,
  });
  const auth = createAuthService({ db, tokens, refreshTtlDays: config.auth.refreshTtlDays });
  const authenticate = requireAuth(tokens, auth);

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
  app.use(corsAllowlist(config.corsOrigins));
  app.use(express.json({ limit: config.jsonBodyLimit }));

  // Probes are exempt from rate limiting (orchestrators poll them constantly).
  app.use(healthRouter({ pool, redis }));

  app.use(rateLimit({ redis, logger, ...config.rateLimit }));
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
      registerLimiter: rateLimit({
        redis,
        logger,
        ...config.auth.registerRateLimit,
        keyPrefix: `${config.rateLimit.keyPrefix}:register`,
        failClosed: true,
      }),
      cookieDomain: config.auth.cookieDomain,
      refreshTtlDays: config.auth.refreshTtlDays,
    }),
  );
  app.use(labRouter({ requireAuth: authenticate }));

  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
