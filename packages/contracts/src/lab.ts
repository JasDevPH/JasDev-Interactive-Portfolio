import { z } from 'zod';

/** `GET /lab/rate-limit/ping` (own 20/min bucket, for the rate-limiter demo). */
export const RateLimitPing = z.strictObject({ ok: z.literal(true) });
export type RateLimitPing = z.infer<typeof RateLimitPing>;

/** `POST /lab/cache/invalidate` (gateway -> catalog with the service key). */
export const CacheInvalidation = z.strictObject({ invalidated: z.literal(true) });
export type CacheInvalidation = z.infer<typeof CacheInvalidation>;

const count = z.number().int().min(0);

/** `GET /lab/data/counts`: live counts per data store. null = store unreachable / not set up. */
export const LabDataCounts = z.strictObject({
  postgres: z.strictObject({
    users: count,
    orders: count,
    stripeEvents: count,
    visits: count.nullable(),
    contactMessages: count,
  }),
  mongo: z.strictObject({ projects: count.nullable() }),
  redis: z.strictObject({ keys: count.nullable() }),
});
export type LabDataCounts = z.infer<typeof LabDataCounts>;

/** One step of `POST /auth/lab/simulate-theft`. */
export const TheftStep = z.strictObject({
  actor: z.enum(['user', 'attacker']),
  action: z.string().min(1),
  status: z.number().int(),
  result: z.string().min(1),
});
export type TheftStep = z.infer<typeof TheftStep>;

export const TheftSimulation = z.strictObject({
  familyId: z.uuid(),
  steps: z.array(TheftStep).length(3),
});
export type TheftSimulation = z.infer<typeof TheftSimulation>;
