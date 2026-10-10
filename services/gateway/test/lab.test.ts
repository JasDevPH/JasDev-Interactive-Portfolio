import { ApiError, LabDataCounts, TheftSimulation } from '@jasdev/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PASSWORD, refreshCookie, refreshSetCookie, uniqueEmail } from './authHelpers.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await makeTestApp({ rateLimitMax: 20 });
});
afterAll(async () => {
  await ctx.pool.query(`DELETE FROM users WHERE email LIKE 't-%@example.test'`);
  await ctx.close();
});

describe('GET /lab/rate-limit/ping (own bucket)', () => {
  it('allows 20 per window then 429s, without touching the global limiter', async () => {
    const statuses: number[] = [];
    let lastRemaining = '';
    for (let i = 0; i < 25; i++) {
      const res = await request(ctx.app).get('/lab/rate-limit/ping');
      statuses.push(res.status);
      if (res.status === 200) lastRemaining = res.headers['ratelimit-remaining'] as string;
    }
    expect(statuses.filter((s) => s === 200)).toHaveLength(20);
    expect(statuses.slice(20)).toEqual([429, 429, 429, 429, 429]);
    expect(lastRemaining).toBe('0');

    // The global limiter (also 20/min here) is untouched: other routes still work.
    const bench = await request(ctx.app).get('/bench/primes?n=10');
    expect(bench.status).toBe(200);
    expect(bench.headers['ratelimit-remaining']).toBe('19');
  });
});

describe('POST /lab/cache/invalidate', () => {
  it('invalidates the catalog cache through the gateway (service key never exposed)', async () => {
    const res = await request(ctx.app).post('/lab/cache/invalidate');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ invalidated: true });
    expect(JSON.stringify(res.headers)).not.toContain(process.env.CATALOG_SERVICE_API_KEY ?? '###');
  });

  it('503 when the catalog link is not configured or unreachable', async () => {
    const noKey = await makeTestApp({ catalog: { serviceKey: undefined } });
    const down = await makeTestApp({ catalog: { url: 'http://127.0.0.1:1' } });
    try {
      for (const app of [noKey.app, down.app]) {
        const res = await request(app).post('/lab/cache/invalidate');
        expect(res.status).toBe(503);
        expect(ApiError.parse(res.body).error.code).toBe('SERVICE_UNAVAILABLE');
      }
    } finally {
      await Promise.all([noKey.close(), down.close()]);
    }
  });

  it('wrong service key is refused by the catalog (503, no detail leaked)', async () => {
    const wrong = await makeTestApp({ catalog: { serviceKey: 'wrong-key-wrong-key-wrong' } });
    try {
      const res = await request(wrong.app).post('/lab/cache/invalidate');
      expect(res.status).toBe(503);
      expect(ApiError.parse(res.body).error.message).toBe('Catalog refused the invalidation');
    } finally {
      await wrong.close();
    }
  });
});

describe('GET /lab/data/counts', () => {
  it('returns live counts per store in the contract shape', async () => {
    const res = await request(ctx.app).get('/lab/data/counts');
    expect(res.status).toBe(200);
    const body = LabDataCounts.parse(res.body);
    expect(body.mongo.projects).toBeGreaterThanOrEqual(0);
    expect(body.redis.keys).toBeGreaterThan(0);
    expect(typeof body.postgres.visits).toBe('number'); // engine migrations applied
  });

  it('reports null for an unreachable catalog instead of failing', async () => {
    const down = await makeTestApp({ catalog: { url: 'http://127.0.0.1:1' } });
    try {
      const body = LabDataCounts.parse((await request(down.app).get('/lab/data/counts')).body);
      expect(body.mongo.projects).toBeNull();
    } finally {
      await down.close();
    }
  });
});

describe('POST /auth/lab/simulate-theft', () => {
  it('rotates, replays the stolen token (reuse detected) and shows the family revoked', async () => {
    const reg = await request(ctx.app)
      .post('/auth/register')
      .send({ email: uniqueEmail(), password: PASSWORD });
    expect(reg.status).toBe(201);

    const res = await request(ctx.app)
      .post('/auth/lab/simulate-theft')
      .set('Cookie', refreshCookie(reg));
    expect(res.status).toBe(200);
    const body = TheftSimulation.parse(res.body);
    expect(body.steps.map((s) => [s.actor, s.status])).toEqual([
      ['user', 200],
      ['attacker', 401],
      ['user', 401],
    ]);
    expect(body.steps[1]?.result).toMatch(/reuse detected/);
    expect(refreshSetCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);

    // The real session is gone: the original access token is rejected.
    const me = await request(ctx.app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${reg.body.accessToken as string}`);
    expect(me.status).toBe(401);
  });

  it('401 without a session', async () => {
    const res = await request(ctx.app).post('/auth/lab/simulate-theft');
    expect(res.status).toBe(401);
  });
});
