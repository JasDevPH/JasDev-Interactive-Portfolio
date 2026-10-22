import type { RequestHandler } from 'express';

import { HttpError } from '../lib/errors.ts';

/**
 * Rejects Brotli-compressed request bodies before any body parser inflates them
 * (CVE-2026-111497, an out-of-bounds write in Node's Brotli decoder). Browsers and the
 * webhook senders never compress request bodies, so this only turns away crafted requests.
 */
export const rejectBrotliBodies: RequestHandler = (req, _res, next) => {
  const encoding = req.headers['content-encoding']?.toLowerCase() ?? '';
  if (encoding.split(',').some((e) => e.trim() === 'br')) {
    next(new HttpError('BAD_REQUEST', 'Brotli-encoded request bodies are not accepted'));
    return;
  }
  next();
};
