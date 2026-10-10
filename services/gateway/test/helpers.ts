import { randomUUID } from 'node:crypto';

import type { Express } from 'express';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import { pino } from 'pino';

import { createApp } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config/env.ts';
import { createPool } from '../src/db/client.ts';
import { createRedis } from '../src/lib/redis.ts';

export type TestContext = {
  app: Express;
  config: Config;
  pool: pg.Pool;
  redis: Redis;
  close: () => Promise<void>;
};

/** Real app wired to the compose Postgres/Redis, with an isolated rate-limit key prefix. */
export async function makeTestApp(
  overrides: { redis?: Redis; pool?: pg.Pool; rateLimitMax?: number } = {},
): Promise<TestContext> {
  const base = loadConfig();
  const config: Config = {
    ...base,
    rateLimit: {
      ...base.rateLimit,
      max: overrides.rateLimitMax ?? base.rateLimit.max,
      keyPrefix: `rl:test:${randomUUID()}`,
    },
  };
  const pool = overrides.pool ?? createPool(config.databaseUrl);
  const redis = overrides.redis ?? createRedis(config.redisUrl);
  redis.on('error', () => {});
  if (redis.status !== 'ready' && redis.status !== 'end') {
    await new Promise<void>((resolve) => redis.once('ready', () => resolve()));
  }
  const app = createApp({ config, logger: pino({ level: 'silent' }), pool, redis });

  return {
    app,
    config,
    pool,
    redis,
    close: async () => {
      const keys =
        redis.status === 'ready' ? await redis.keys(`${config.rateLimit.keyPrefix}:*`) : [];
      if (keys.length) await redis.del(...keys);
      await Promise.allSettled([pool.end(), redis.status === 'end' ? undefined : redis.quit()]);
    },
  };
}
