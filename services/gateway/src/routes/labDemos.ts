import type { CacheInvalidation, LabDataCounts, RateLimitPing } from '@jasdev/contracts';
import { Router, type RequestHandler } from 'express';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import type { Logger } from 'pino';

import { HttpError } from '../lib/errors.ts';
import { getRequestId } from '../middleware/requestContext.ts';

/**
 * The rate-limiter demo target. Mounted BEFORE the global limiter with its own bucket, so the
 * "fire 30 requests" demo never locks the visitor out of the other Lab panels.
 */
export function labRateLimitRouter({ limiter }: { limiter: RequestHandler }): Router {
  const router = Router();
  router.get('/lab/rate-limit/ping', limiter, (_req, res) => {
    const body: RateLimitPing = { ok: true };
    res.setHeader('Cache-Control', 'no-store');
    res.json(body);
  });
  return router;
}

async function count(pool: pg.Pool, table: string): Promise<number> {
  const { rows } = await pool.query<{ n: string }>(`SELECT count(*)::bigint AS n FROM ${table}`);
  return Number(rows[0]?.n ?? 0);
}

export function labDemosRouter({
  pool,
  redis,
  logger,
  catalogUrl,
  catalogServiceKey,
  invalidateLimiter,
}: {
  pool: pg.Pool;
  redis: Redis;
  logger: Logger;
  catalogUrl: string;
  catalogServiceKey: string | undefined;
  invalidateLimiter: RequestHandler;
}): Router {
  const router = Router();

  // Privileged action proxied with the service key; the browser never sees the key.
  router.post('/lab/cache/invalidate', invalidateLimiter, async (_req, res) => {
    if (!catalogServiceKey)
      throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog link not configured');
    let status: number;
    try {
      const upstream = await fetch(`${catalogUrl}/cache/invalidate`, {
        method: 'POST',
        headers: { 'X-Service-Key': catalogServiceKey, 'X-Request-Id': getRequestId(res) },
        signal: AbortSignal.timeout(3_000),
      });
      status = upstream.status;
    } catch (err) {
      logger.warn({ err: (err as Error).message }, 'catalog unreachable for cache invalidation');
      throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog service unavailable');
    }
    if (status !== 200) {
      logger.error({ status }, 'catalog rejected cache invalidation');
      throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog refused the invalidation');
    }
    const body: CacheInvalidation = { invalidated: true };
    res.json(body);
  });

  router.get('/lab/data/counts', async (_req, res) => {
    // Table names are constants (never user input); counts are cheap at portfolio scale.
    const [users, orders, stripeEvents, contactMessages] = await Promise.all([
      count(pool, 'users'),
      count(pool, 'orders'),
      count(pool, 'stripe_events'),
      count(pool, 'contact_messages'),
    ]);
    // `visits` belongs to the engine service and may not be migrated yet.
    const { rows } = await pool.query<{ exists: boolean }>(
      `SELECT to_regclass('public.visits') IS NOT NULL AS exists`,
    );
    const visits = rows[0]?.exists ? await count(pool, 'visits') : null;

    const [mongoProjects, redisKeys] = await Promise.all([
      fetch(`${catalogUrl}/meta`, { signal: AbortSignal.timeout(2_000) })
        .then(async (r) => (r.ok ? ((await r.json()) as { projects: number }).projects : null))
        .catch(() => null),
      redis.dbsize().catch(() => null),
    ]);

    const body: LabDataCounts = {
      postgres: { users, orders, stripeEvents, visits, contactMessages },
      mongo: { projects: mongoProjects },
      redis: { keys: redisKeys },
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(body);
  });

  return router;
}
