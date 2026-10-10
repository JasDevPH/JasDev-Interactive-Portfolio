import { z } from 'zod';

import { ServiceName } from './headers.ts';

export const BENCH_PRIMES_MAX_N = 200_000;

/**
 * Query for `GET /bench/primes?n=<int>`. Query strings arrive as text, so `n` is coerced,
 * but it must be a plain base-10 integer (no "1e3", "0x10", decimals, signs or blanks).
 */
export const BenchPrimesQuery = z.strictObject({
  n: z
    .string()
    .regex(/^\d{1,6}$/, 'n must be a non-negative integer')
    .transform(Number)
    .pipe(z.number().int().min(0).max(BENCH_PRIMES_MAX_N)),
});
export type BenchPrimesQuery = z.output<typeof BenchPrimesQuery>;

/** Polyglot benchmark contract, identical across gateway (Express), catalog (FastAPI), engine (Go). */
export const BenchResult = z.strictObject({
  service: ServiceName,
  n: z.number().int().min(0).max(BENCH_PRIMES_MAX_N),
  /** Number of primes <= n. */
  count: z.number().int().min(0),
  durationMs: z.number().nonnegative(),
});
export type BenchResult = z.infer<typeof BenchResult>;
