import type { UserRole } from '@jasdev/contracts';
import type { RequestHandler } from 'express';

import { HttpError } from '../lib/errors.ts';
import { getAuth } from './requireAuth.ts';

/** Use after requireAuth: 403 unless the access token carries one of the allowed roles. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(getAuth(res).role)) {
      throw new HttpError('FORBIDDEN', 'You do not have access to this resource');
    }
    next();
  };
}
