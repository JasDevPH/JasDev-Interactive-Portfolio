import { describe, expect, it } from 'vitest';

import primes from '../fixtures/primes.json' with { type: 'json' };
import { BENCH_PRIMES_MAX_N, BenchPrimesQuery, BenchResult } from '../src/index.ts';

/** Reference sieve, used only to prove the shared fixture values are correct. */
function countPrimes(n: number): number {
  if (n < 2) return 0;
  const composite = new Uint8Array(n + 1);
  let count = 0;
  for (let i = 2; i <= n; i++) {
    if (composite[i]) continue;
    count++;
    for (let j = i * i; j <= n; j += i) composite[j] = 1;
  }
  return count;
}

describe('BenchPrimesQuery', () => {
  it.each(['0', '1', '1000', String(BENCH_PRIMES_MAX_N)])('accepts n=%s', (n) => {
    expect(BenchPrimesQuery.parse({ n })).toEqual({ n: Number(n) });
  });

  it.each([
    ['above max', '200001'],
    ['negative', '-1'],
    ['decimal', '10.5'],
    ['exponent', '1e3'],
    ['hex', '0x10'],
    ['empty', ''],
    ['whitespace', ' 10'],
    ['text', 'abc'],
    ['huge', '9999999999'],
  ])('rejects %s (%s)', (_label, n) => {
    expect(BenchPrimesQuery.safeParse({ n }).success).toBe(false);
  });

  it('rejects a missing n and unknown params', () => {
    expect(BenchPrimesQuery.safeParse({}).success).toBe(false);
    expect(BenchPrimesQuery.safeParse({ n: '10', extra: '1' }).success).toBe(false);
  });
});

describe('BenchResult', () => {
  it('accepts a contract-shaped result from each service', () => {
    for (const service of ['gateway', 'catalog', 'engine'] as const) {
      const r = { service, n: 1000, count: 168, durationMs: 0.42 };
      expect(BenchResult.parse(r)).toEqual(r);
    }
  });

  it.each([
    ['unknown service', { service: 'rust', n: 10, count: 4, durationMs: 1 }],
    ['negative duration', { service: 'engine', n: 10, count: 4, durationMs: -1 }],
    ['non-integer count', { service: 'engine', n: 10, count: 4.5, durationMs: 1 }],
    ['n above max', { service: 'engine', n: 200001, count: 1, durationMs: 1 }],
    ['missing durationMs', { service: 'engine', n: 10, count: 4 }],
    ['string n', { service: 'engine', n: '10', count: 4, durationMs: 1 }],
  ])('rejects %s', (_label, body) => {
    expect(BenchResult.safeParse(body).success).toBe(false);
  });
});

describe('fixtures/primes.json', () => {
  it.each(primes.cases)('pi($n) = $count matches a reference sieve', ({ n, count }) => {
    expect(countPrimes(n)).toBe(count);
  });

  it('covers the max allowed n', () => {
    expect(primes.cases.some((c) => c.n === BENCH_PRIMES_MAX_N)).toBe(true);
  });
});
