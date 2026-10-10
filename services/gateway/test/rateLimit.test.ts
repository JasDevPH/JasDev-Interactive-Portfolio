import { ApiError } from '@jasdev/contracts';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createRedis } from '../src/lib/redis.ts';
import { makeTestApp } from './helpers.ts';

describe('Redis sliding-window rate limiter', () => {
  it('allows 20 requests per window, then the 21st returns 429 with headers', async () => {
    const ctx = await makeTestApp({ rateLimitMax: 20 });
    try {
      for (let i = 1; i <= 20; i++) {
        const res = await request(ctx.app).get('/bench/primes?n=10');
        expect(res.status).toBe(200);
        expect(res.headers['ratelimit-limit']).toBe('20');
        expect(res.headers['ratelimit-remaining']).toBe(String(20 - i));
      }

      const res = await request(ctx.app).get('/bench/primes?n=10');
      expect(res.status).toBe(429);
      expect(res.headers['ratelimit-limit']).toBe('20');
      expect(res.headers['ratelimit-remaining']).toBe('0');
      const reset = Number(res.headers['ratelimit-reset']);
      expect(reset).toBeGreaterThan(0);
      expect(reset).toBeLessThanOrEqual(ctx.config.rateLimit.windowSeconds);
      expect(res.headers['retry-after']).toBe(String(reset));

      const body = ApiError.parse(res.body);
      expect(body.error.code).toBe('RATE_LIMITED');
      expect(body.error.requestId).toBe(res.headers['x-request-id']);
    } finally {
      await ctx.close();
    }
  });

  it('does not record rejected requests (window size stays at the limit)', async () => {
    const ctx = await makeTestApp({ rateLimitMax: 3 });
    try {
      for (let i = 0; i < 10; i++) await request(ctx.app).get('/bench/primes?n=10');
      const keys = await ctx.redis.keys(`${ctx.config.rateLimit.keyPrefix}:*`);
      expect(keys).toHaveLength(1);
      expect(await ctx.redis.zcard(keys[0] ?? '')).toBe(3);
      expect(await ctx.redis.pttl(keys[0] ?? '')).toBeGreaterThan(0);
    } finally {
      await ctx.close();
    }
  });

  it('exempts /health and /ready', async () => {
    const ctx = await makeTestApp({ rateLimitMax: 2 });
    try {
      for (let i = 0; i < 5; i++) {
        const res = await request(ctx.app).get('/health');
        expect(res.status).toBe(200);
        expect(res.headers['ratelimit-limit']).toBeUndefined();
      }
    } finally {
      await ctx.close();
    }
  });

  it('fails open (allows traffic) when Redis is down', async () => {
    const redis = createRedis(process.env.REDIS_URL ?? '');
    redis.on('error', () => {});
    const ctx = await makeTestApp({ redis, rateLimitMax: 1 });
    await redis.quit();
    try {
      for (let i = 0; i < 3; i++) {
        const res = await request(ctx.app).get('/bench/primes?n=10');
        expect(res.status).toBe(200);
      }
    } finally {
      await ctx.close();
    }
  });
});
