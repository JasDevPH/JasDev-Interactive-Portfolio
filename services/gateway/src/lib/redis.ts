import { Redis } from 'ioredis';

export function createRedis(redisUrl: string): Redis {
  return new Redis(redisUrl, {
    // Fail commands fast instead of queueing them while Redis is unreachable,
    // so /ready and the rate limiter can react immediately.
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 5_000,
    lazyConnect: false,
  });
}
