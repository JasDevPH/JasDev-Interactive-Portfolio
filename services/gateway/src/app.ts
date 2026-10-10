import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

import type { Config } from './config/env.ts';
import { corsAllowlist } from './middleware/cors.ts';
import { errorHandler, notFound } from './middleware/errors.ts';
import { rateLimit } from './middleware/rateLimit.ts';
import { getRequestId, requestContext } from './middleware/requestContext.ts';
import { benchRouter } from './routes/bench.ts';
import { healthRouter } from './routes/health.ts';

export type AppDeps = {
  config: Config;
  logger: Logger;
  pool: pg.Pool;
  redis: Redis;
};

/** Builds the Express app. Dependencies are injected so tests can supply their own. */
export function createApp({ config, logger, pool, redis }: AppDeps): Express {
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

  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
