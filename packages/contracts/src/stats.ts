import { z } from 'zod';

/** `GET /stats/visits` (engine): aggregated visit counts, cached in Redis. */
export const VisitStats = z.strictObject({
  total: z.number().int().min(0),
  last24h: z.number().int().min(0),
  byDay: z.array(z.strictObject({ date: z.iso.date(), count: z.number().int().min(0) })),
  topPaths: z.array(z.strictObject({ path: z.string(), count: z.number().int().min(0) })),
});
export type VisitStats = z.infer<typeof VisitStats>;
