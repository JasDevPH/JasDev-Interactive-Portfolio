import { HEADERS } from '@jasdev/contracts';
import type { Request, RequestHandler } from 'express';
import type { Logger } from 'pino';

import { errorBody } from '../lib/errors.ts';
import { getRequestId } from './requestContext.ts';

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

type SiteverifyResult = { success: boolean; 'error-codes'?: string[]; hostname?: string };

export type TurnstileOptions = {
  /** Server secret. undefined = verification off (local dev and tests without keys). */
  secret: string | undefined;
  logger: Logger;
  /** Visitor IP sent to Cloudflare as remoteip (default: req.ip). */
  remoteIp?: (req: Request) => string | undefined;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/**
 * Cloudflare Turnstile: the browser solves the widget, sends its single-use token in
 * X-Turnstile-Token, and this middleware redeems it with siteverify before the route runs.
 * Fails closed: a missing or rejected token is 403, and an unreachable siteverify is 503.
 */
export function requireHuman({
  secret,
  logger,
  remoteIp = (req) => req.ip,
  fetchImpl = fetch,
  timeoutMs = 5_000,
}: TurnstileOptions): RequestHandler {
  if (!secret) {
    return (_req, _res, next) => next();
  }

  return async (req, res, next) => {
    const requestId = getRequestId(res);
    const token = req.get(HEADERS.turnstileToken)?.trim();
    if (!token || token.length > 2048) {
      res
        .status(403)
        .json(errorBody('FORBIDDEN', 'Human verification is required. Please retry.', requestId));
      return;
    }

    const body = new URLSearchParams({ secret, response: token, idempotency_key: requestId });
    const ip = remoteIp(req);
    if (ip) body.set('remoteip', ip);

    let result: SiteverifyResult;
    try {
      const r = await fetchImpl(SITEVERIFY_URL, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!r.ok) throw new Error(`siteverify HTTP ${r.status}`);
      result = (await r.json()) as SiteverifyResult;
    } catch (err) {
      logger.error({ err, requestId }, 'turnstile siteverify unreachable');
      res
        .status(503)
        .json(
          errorBody(
            'SERVICE_UNAVAILABLE',
            'Human verification is unavailable. Please try again shortly.',
            requestId,
          ),
        );
      return;
    }

    if (!result.success) {
      logger.warn(
        { requestId, errorCodes: result['error-codes'], path: req.path },
        'turnstile rejected',
      );
      res
        .status(403)
        .json(errorBody('FORBIDDEN', 'Human verification failed. Please retry.', requestId));
      return;
    }
    next();
  };
}
