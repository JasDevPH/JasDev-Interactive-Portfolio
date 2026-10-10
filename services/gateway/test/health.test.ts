import { HealthStatus, ReadyStatus } from '@jasdev/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPool } from '../src/db/client.ts';
import { createRedis } from '../src/lib/redis.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

describe('GET /health', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await makeTestApp();
  });
  afterAll(() => ctx.close());

  it('returns 200 with the contract body and standard headers', async () => {
    const res = await request(ctx.app).get('/health');
    expect(res.status).toBe(200);
    expect(HealthStatus.parse(res.body)).toEqual({ status: 'ok', service: 'gateway' });
    expect(res.headers['x-service']).toBe('gateway');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers['x-response-time']).toMatch(/^\d+\.\d{2}ms$/);
  });
});

describe('GET /ready', () => {
  it('returns 200 when Postgres and Redis are reachable', async () => {
    const ctx = await makeTestApp();
    try {
      const res = await request(ctx.app).get('/ready');
      expect(res.status).toBe(200);
      expect(ReadyStatus.parse(res.body)).toEqual({
        status: 'ok',
        service: 'gateway',
        checks: { postgres: 'ok', redis: 'ok' },
      });
    } finally {
      await ctx.close();
    }
  });

  it('returns 503 when Redis is stopped', async () => {
    const redis = createRedis(process.env.REDIS_URL ?? '');
    redis.on('error', () => {});
    const ctx = await makeTestApp({ redis });
    await redis.quit(); // the app's Redis connection is now gone
    try {
      const res = await request(ctx.app).get('/ready');
      expect(res.status).toBe(503);
      expect(ReadyStatus.parse(res.body)).toEqual({
        status: 'unavailable',
        service: 'gateway',
        checks: { postgres: 'ok', redis: 'fail' },
      });
    } finally {
      await ctx.close();
    }
  });

  it('returns 503 when Postgres is unreachable', async () => {
    const pool = createPool('postgres://nobody:nothing@127.0.0.1:1/none');
    pool.on('error', () => {});
    const ctx = await makeTestApp({ pool });
    try {
      const res = await request(ctx.app).get('/ready');
      expect(res.status).toBe(503);
      expect(res.body.checks).toEqual({ postgres: 'fail', redis: 'ok' });
    } finally {
      await ctx.close();
    }
  });
});
