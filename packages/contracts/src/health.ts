import { z } from 'zod';

import { ServiceName } from './headers.ts';

/** `GET /health`: liveness only, never touches dependencies. */
export const HealthStatus = z.strictObject({
  status: z.literal('ok'),
  service: ServiceName,
});
export type HealthStatus = z.infer<typeof HealthStatus>;

export const DependencyCheck = z.enum(['ok', 'fail']);

/**
 * `GET /ready`: readiness, checks each dependency (postgres, mongo, redis...).
 * 200 with status "ok" when all pass, 503 with status "unavailable" otherwise.
 */
export const ReadyStatus = z.strictObject({
  status: z.enum(['ok', 'unavailable']),
  service: ServiceName,
  checks: z.record(z.string().min(1), DependencyCheck),
});
export type ReadyStatus = z.infer<typeof ReadyStatus>;
