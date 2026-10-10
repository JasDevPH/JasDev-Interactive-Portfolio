import type { HealthStatus, ReadyStatus } from '@jasdev/contracts';
import { Router } from 'express';
import type { Redis } from 'ioredis';
import type pg from 'pg';

const CHECK_TIMEOUT_MS = 1_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

async function check(fn: () => Promise<unknown>): Promise<'ok' | 'fail'> {
  try {
    await withTimeout(fn(), CHECK_TIMEOUT_MS);
    return 'ok';
  } catch {
    return 'fail';
  }
}

export function healthRouter({ pool, redis }: { pool: pg.Pool; redis: Redis }): Router {
  const router = Router();

  // Liveness: the process is up. Never touches dependencies.
  router.get('/health', (_req, res) => {
    const body: HealthStatus = { status: 'ok', service: 'gateway' };
    res.json(body);
  });

  // Readiness: can we serve traffic? Checks Postgres and Redis in parallel.
  router.get('/ready', async (_req, res) => {
    const [postgres, redisCheck] = await Promise.all([
      check(() => pool.query('SELECT 1')),
      check(() => redis.ping()),
    ]);
    const ready = postgres === 'ok' && redisCheck === 'ok';
    const body: ReadyStatus = {
      status: ready ? 'ok' : 'unavailable',
      service: 'gateway',
      checks: { postgres, redis: redisCheck },
    };
    res.status(ready ? 200 : 503).json(body);
  });

  return router;
}
