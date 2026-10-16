import { z } from 'zod';

/** Headers every service sets on every response. */
export const HEADERS = {
  requestId: 'X-Request-Id',
  responseTime: 'X-Response-Time',
  cache: 'X-Cache',
  service: 'X-Service',
  idempotencyKey: 'Idempotency-Key',
  rateLimitLimit: 'RateLimit-Limit',
  rateLimitRemaining: 'RateLimit-Remaining',
  rateLimitReset: 'RateLimit-Reset',
  retryAfter: 'Retry-After',
  /** Cloudflare Turnstile token, redeemed by the gateway on register, contact and checkout. */
  turnstileToken: 'X-Turnstile-Token',
} as const;

export const SERVICE_NAMES = ['gateway', 'catalog', 'engine'] as const;
export const ServiceName = z.enum(SERVICE_NAMES);
export type ServiceName = z.infer<typeof ServiceName>;

export const CacheStatus = z.enum(['HIT', 'MISS']);
export type CacheStatus = z.infer<typeof CacheStatus>;
