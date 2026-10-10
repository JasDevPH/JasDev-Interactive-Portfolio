import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';

import { HEADERS } from '@jasdev/contracts';
import type { RequestHandler, Response } from 'express';

const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function getRequestId(res: Response): string {
  return (res.locals.requestId as string | undefined) ?? 'unknown';
}

/**
 * Assigns a request id (echoing a well-formed incoming `X-Request-Id`, otherwise a new UUID),
 * and stamps `X-Request-Id`, `X-Service` and `X-Response-Time` on every response.
 */
export function requestContext(): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get(HEADERS.requestId);
    const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    res.locals.requestId = requestId;
    res.setHeader(HEADERS.requestId, requestId);
    res.setHeader(HEADERS.service, 'gateway');

    // X-Response-Time must be set just before headers are flushed.
    const start = process.hrtime.bigint();
    const writeHead = res.writeHead as (...args: unknown[]) => ServerResponse;
    res.writeHead = function (this: ServerResponse, ...args: unknown[]) {
      if (!this.headersSent) {
        const ms = Number(process.hrtime.bigint() - start) / 1e6;
        this.setHeader(HEADERS.responseTime, `${ms.toFixed(2)}ms`);
      }
      return writeHead.apply(this, args);
    } as typeof res.writeHead;

    next();
  };
}
