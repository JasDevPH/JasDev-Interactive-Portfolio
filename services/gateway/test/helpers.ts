import { randomUUID } from 'node:crypto';

import type { Express } from 'express';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import { pino } from 'pino';

import { createApp } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config/env.ts';
import { createPool } from '../src/db/client.ts';
import { createRedis } from '../src/lib/redis.ts';
import type { PaymentsProvider } from '../src/payments/provider.ts';

export type TestContext = {
  app: Express;
  config: Config;
  pool: pg.Pool;
  redis: Redis;
  close: () => Promise<void>;
};

/** Real app wired to the compose Postgres/Redis, with an isolated rate-limit key prefix. */
export async function makeTestApp(
  overrides: {
    redis?: Redis;
    pool?: pg.Pool;
    rateLimitMax?: number;
    /** Login/register limits default to 1000 in tests so only the limiter tests trip them. */
    loginMax?: number;
    registerMax?: number;
    checkoutMax?: number;
    contactMax?: number;
    webServiceKey?: string;
    catalog?: Partial<Config['catalog']>;
    webRevalidateUrl?: string;
    cookie?: { sameSite?: Config['auth']['cookieSameSite']; partitioned?: boolean };
    /** Override payment settings (mode, simulatedWebhookUrl, ...). */
    stripe?: Partial<Config['stripe']>;
    paymentsProvider?: PaymentsProvider;
    /** Email (Resend) settings; off unless a test opts in with a fake Resend URL. */
    email?: Config['email'];
    turnstileSecret?: string;
  } = {},
): Promise<TestContext> {
  const base = loadConfig();
  const config: Config = {
    ...base,
    rateLimit: {
      ...base.rateLimit,
      max: overrides.rateLimitMax ?? base.rateLimit.max,
      keyPrefix: `rl:test:${randomUUID()}`,
    },
    auth: {
      ...base.auth,
      loginRateLimit: { ...base.auth.loginRateLimit, max: overrides.loginMax ?? 1000 },
      registerRateLimit: { ...base.auth.registerRateLimit, max: overrides.registerMax ?? 1000 },
      cookieSameSite: overrides.cookie?.sameSite ?? base.auth.cookieSameSite,
      cookiePartitioned: overrides.cookie?.partitioned ?? base.auth.cookiePartitioned,
    },
    catalog: { ...base.catalog, ...overrides.catalog },
    // Never call a real website from tests unless a test opts in.
    webRevalidateUrl: overrides.webRevalidateUrl,
    // Never send real email from tests, even when the developer .env has a Resend key.
    email: overrides.email,
    // Turnstile is off unless a test opts in (it would call Cloudflare otherwise).
    turnstileSecret: overrides.turnstileSecret,
    contact: {
      rateLimit: { ...base.contact.rateLimit, max: overrides.contactMax ?? 1000 },
      webServiceKey: overrides.webServiceKey,
    },
    stripe: {
      ...base.stripe,
      // Never deliver test webhooks to a real relay from the developer's .env.
      simulatedWebhookUrl: undefined,
      ...overrides.stripe,
      checkoutRateLimit: { ...base.stripe.checkoutRateLimit, max: overrides.checkoutMax ?? 1000 },
    },
  };
  const pool = overrides.pool ?? createPool(config.databaseUrl);
  const redis = overrides.redis ?? createRedis(config.redisUrl);
  redis.on('error', () => {});
  if (redis.status !== 'ready' && redis.status !== 'end') {
    await new Promise<void>((resolve) => redis.once('ready', () => resolve()));
  }
  const app = createApp({
    config,
    logger: pino({ level: 'silent' }),
    pool,
    redis,
    ...(overrides.paymentsProvider ? { paymentsProvider: overrides.paymentsProvider } : {}),
  });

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
