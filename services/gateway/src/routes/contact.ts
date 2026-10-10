import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

import { ContactRequest } from '@jasdev/contracts';
import { Router, type Request, type RequestHandler } from 'express';
import type { Logger } from 'pino';

import type { Db } from '../db/client.ts';
import { contactMessages } from '../db/schema.ts';
import { HttpError } from '../lib/errors.ts';
import { getRequestId } from '../middleware/requestContext.ts';

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * The visitor's IP. The web app's Server Action calls the gateway from its own server, so it
 * forwards the visitor IP in X-Client-Ip together with X-Web-Key. The header is trusted only
 * when the key matches (constant-time); anyone else is identified by their own socket IP, so
 * spoofing X-Client-Ip gains nothing.
 */
export function clientIp(req: Request, webServiceKey: string | undefined): string {
  const forwarded = req.get('x-client-ip');
  const key = req.get('x-web-key');
  if (webServiceKey && key && forwarded && isIP(forwarded) && safeEqual(key, webServiceKey)) {
    return forwarded;
  }
  return req.ip ?? 'unknown';
}

export function contactRouter({
  db,
  logger,
  limiter,
  webServiceKey,
  ipHashSecret,
}: {
  db: Db;
  logger: Logger;
  limiter: RequestHandler;
  webServiceKey: string | undefined;
  ipHashSecret: string;
}): Router {
  const router = Router();

  router.post('/contact', limiter, async (req, res) => {
    const parsed = ContactRequest.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new HttpError(
        'VALIDATION_ERROR',
        `${issue?.path.join('.') || 'body'}: ${issue?.message ?? 'invalid body'}`,
      );
    }
    const { name, email, message, website } = parsed.data;
    const ip = clientIp(req, webServiceKey);

    // Honeypot: bots fill every field. Answer exactly like a success so they learn nothing.
    if (website) {
      logger.info({ requestId: getRequestId(res) }, 'contact honeypot triggered, dropped');
      res.status(202).end();
      return;
    }

    const ipHash = createHmac('sha256', ipHashSecret).update(ip).digest('hex');
    await db.insert(contactMessages).values({ name, email, message, ipHash });
    logger.info({ requestId: getRequestId(res) }, 'contact message stored');
    res.status(202).end();
  });

  return router;
}
