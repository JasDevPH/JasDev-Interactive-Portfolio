import { ApiError, BenchResult } from '@jasdev/contracts';
import primes from '@jasdev/contracts/fixtures/primes.json' with { type: 'json' };
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { countPrimes } from '../src/lib/primes.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

describe('countPrimes', () => {
  it.each(primes.cases)('pi($n) = $count', ({ n, count }) => {
    expect(countPrimes(n)).toBe(count);
  });
});

describe('GET /bench/primes', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    // High limit so this file never trips the rate limiter.
    ctx = await makeTestApp({ rateLimitMax: 1000 });
  });
  afterAll(() => ctx.close());

  it.each(primes.cases)(
    'n=$n returns the contract body with count $count',
    async ({ n, count }) => {
      const res = await request(ctx.app).get(`/bench/primes?n=${n}`);
      expect(res.status).toBe(200);
      const body = BenchResult.parse(res.body);
      expect(body).toMatchObject({ service: 'gateway', n, count });
      expect(body.durationMs).toBeGreaterThanOrEqual(0);
    },
  );

  it.each([
    ['above max', 'n=200001'],
    ['negative', 'n=-5'],
    ['decimal', 'n=10.5'],
    ['exponent', 'n=1e3'],
    ['text', 'n=abc'],
    ['missing', ''],
    ['repeated param', 'n=1&n=2'],
    ['unknown param', 'n=10&debug=1'],
  ])('rejects %s with 400 in the standard error shape', async (_label, qs) => {
    const res = await request(ctx.app).get(`/bench/primes?${qs}`);
    expect(res.status).toBe(400);
    const body = ApiError.parse(res.body);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.requestId).toBe(res.headers['x-request-id']);
  });
});
