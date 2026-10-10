import { randomUUID } from 'node:crypto';

import { HEADERS } from '@jasdev/contracts';
import type { Request, RequestHandler } from 'express';
import type { Redis, Result } from 'ioredis';
import type { Logger } from 'pino';

import { errorBody } from '../lib/errors.ts';
import { getRequestId } from './requestContext.ts';

/**
 * Sliding-window log in a sorted set, evaluated atomically in Redis.
 * Uses the Redis server clock so every gateway instance agrees on "now".
 * Rejected requests are not recorded, so a blocked client recovers as the window slides.
 * Returns { allowed (0|1), count in window, ms until the oldest entry expires }.
 */
const SLIDING_WINDOW_LUA = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])
local allowed = 0
if count < limit then
  redis.call('ZADD', KEYS[1], now, now .. '-' .. ARGV[3])
  count = count + 1
  allowed = 1
end
redis.call('PEXPIRE', KEYS[1], window)
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
local resetMs = window
if oldest[2] then resetMs = tonumber(oldest[2]) + window - now end
return { allowed, count, resetMs }
`;

declare module 'ioredis' {
  interface RedisCommander<Context> {
    slidingWindow(
      key: string,
      windowMs: number,
      limit: number,
      member: string,
    ): Result<[number, number, number], Context>;
  }
}

/** Clients that already have the script registered (defineCommand once per client). */
const registered = new WeakSet<Redis>();

export type RateLimitOptions = {
  redis: Redis;
  logger: Logger;
  windowSeconds: number;
  max: number;
  keyPrefix: string;
  /** Bucket key for a request (default: client IP). */
  key?: (req: Request) => string;
  /**
   * When Redis is unreachable: false (default) lets traffic through; true answers 503.
   * Use true where unthrottled access is dangerous (login, register).
   */
  failClosed?: boolean;
};

export function rateLimit({
  redis,
  logger,
  windowSeconds,
  max,
  keyPrefix,
  key = (req) => req.ip ?? 'unknown',
  failClosed = false,
}: RateLimitOptions): RequestHandler {
  if (!registered.has(redis)) {
    redis.defineCommand('slidingWindow', { numberOfKeys: 1, lua: SLIDING_WINDOW_LUA });
    registered.add(redis);
  }
  const windowMs = windowSeconds * 1000;

  return async (req, res, next) => {
    const bucket = `${keyPrefix}:${key(req)}`;
    let result: [number, number, number];
    try {
      result = await redis.slidingWindow(bucket, windowMs, max, randomUUID());
    } catch (err) {
      const requestId = getRequestId(res);
      if (failClosed) {
        logger.error({ err, requestId, keyPrefix }, 'rate limiter unavailable, failing closed');
        res
          .status(503)
          .json(
            errorBody(
              'SERVICE_UNAVAILABLE',
              'Temporarily unavailable, try again shortly',
              requestId,
            ),
          );
        return;
      }
      // Fail open: an outage in the limiter must not take the whole API down with it.
      logger.warn({ err, requestId, keyPrefix }, 'rate limiter unavailable, allowing');
      return next();
    }

    const [allowed, count, resetMs] = result;
    const resetSeconds = Math.max(1, Math.ceil(resetMs / 1000));
    res.setHeader(HEADERS.rateLimitLimit, String(max));
    res.setHeader(HEADERS.rateLimitRemaining, String(Math.max(0, max - count)));
    res.setHeader(HEADERS.rateLimitReset, String(resetSeconds));

    if (allowed === 1) return next();

    res.setHeader(HEADERS.retryAfter, String(resetSeconds));
    res
      .status(429)
      .json(
        errorBody(
          'RATE_LIMITED',
          `Too many requests, retry in ${resetSeconds}s`,
          getRequestId(res),
        ),
      );
  };
}
