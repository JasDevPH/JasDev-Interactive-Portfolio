import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';

import { errorBody, HttpError } from '../lib/errors.ts';
import { captureError } from '../lib/sentry.ts';
import { getRequestId } from './requestContext.ts';

export const notFound: RequestHandler = (req, res) => {
  res
    .status(404)
    .json(errorBody('NOT_FOUND', `Route ${req.method} ${req.path} not found`, getRequestId(res)));
};

type BodyParserError = Error & { type?: string; status?: number };

/** Turns every error into the standard error shape. Internals never reach the client. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  // Express identifies error handlers by arity, so all four parameters must stay.
  return (err: unknown, _req, res, _next) => {
    const requestId = getRequestId(res);

    if (res.headersSent) {
      logger.error({ err, requestId }, 'error after headers were sent');
      captureError(err, requestId);
      res.end();
      return;
    }

    if (err instanceof HttpError) {
      res.status(err.status).json(errorBody(err.code, err.message, requestId));
      return;
    }

    const bpErr = err as BodyParserError;
    if (bpErr?.type === 'entity.too.large') {
      res.status(413).json(errorBody('PAYLOAD_TOO_LARGE', 'Request body too large', requestId));
      return;
    }
    if (bpErr?.type === 'entity.parse.failed') {
      res.status(400).json(errorBody('BAD_REQUEST', 'Malformed JSON body', requestId));
      return;
    }

    logger.error({ err, requestId }, 'unhandled error');
    captureError(err, requestId);
    res.status(500).json(errorBody('INTERNAL_ERROR', 'Internal server error', requestId));
  };
}
