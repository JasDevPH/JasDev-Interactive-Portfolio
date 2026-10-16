import { HEADERS } from '@jasdev/contracts';
import cors from 'cors';
import type { RequestHandler } from 'express';

import { HttpError } from '../lib/errors.ts';

/**
 * CORS with an exact-match origin allowlist. Requests without an Origin header (curl,
 * server-to-server) pass; a browser request from any other origin gets a 403 in the
 * standard error shape and no Access-Control-Allow-Origin header.
 */
export function corsAllowlist(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins.map((o) => new URL(o).origin));
  return cors({
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) return callback(null, true);
      callback(new HttpError('FORBIDDEN', 'Origin not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      HEADERS.idempotencyKey,
      HEADERS.requestId,
      HEADERS.turnstileToken,
    ],
    exposedHeaders: [
      HEADERS.requestId,
      HEADERS.responseTime,
      HEADERS.service,
      HEADERS.cache,
      HEADERS.rateLimitLimit,
      HEADERS.rateLimitRemaining,
      HEADERS.rateLimitReset,
      HEADERS.retryAfter,
    ],
    maxAge: 600,
  });
}
