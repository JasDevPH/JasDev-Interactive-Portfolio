import { BenchPrimesQuery, type BenchResult } from '@jasdev/contracts';
import { Router } from 'express';

import { HttpError } from '../lib/errors.ts';
import { countPrimes } from '../lib/primes.ts';

export function benchRouter(): Router {
  const router = Router();

  router.get('/bench/primes', (req, res) => {
    const parsed = BenchPrimesQuery.safeParse(req.query);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.join('.') || 'query';
      throw new HttpError('VALIDATION_ERROR', `${where}: ${issue?.message ?? 'invalid query'}`);
    }
    const { n } = parsed.data;
    const start = performance.now();
    const count = countPrimes(n);
    const durationMs = Number((performance.now() - start).toFixed(3));
    const body: BenchResult = { service: 'gateway', n, count, durationMs };
    res.json(body);
  });

  return router;
}
