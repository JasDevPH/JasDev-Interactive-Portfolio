import type { RequestHandler, Response } from 'express';

import type { AuthService } from '../auth/service.ts';
import { HttpError } from '../lib/errors.ts';
import type { AccessClaims, TokenService } from '../lib/tokens.ts';

export function getAuth(res: Response): AccessClaims {
  const claims = res.locals.auth as AccessClaims | undefined;
  if (!claims) throw new Error('getAuth() used on a route without requireAuth');
  return claims;
}

/**
 * Requires `Authorization: Bearer <access JWT>`. Beyond signature/expiry, the token's refresh
 * family must still be active, so logout or theft detection cuts access off immediately
 * instead of waiting for the 15-minute expiry.
 */
export function requireAuth(tokens: TokenService, auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(header);
    if (!match?.[1]) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      throw new HttpError('UNAUTHORIZED', 'Missing bearer token');
    }

    let claims: AccessClaims;
    try {
      claims = await tokens.verifyAccess(match[1]);
    } catch {
      res.setHeader('WWW-Authenticate', 'Bearer error="invalid_token"');
      throw new HttpError('UNAUTHORIZED', 'Invalid or expired access token');
    }

    if (!(await auth.isFamilyActive(claims.fam))) {
      res.setHeader('WWW-Authenticate', 'Bearer error="invalid_token"');
      throw new HttpError('UNAUTHORIZED', 'Session has been revoked');
    }

    res.locals.auth = claims;
    next();
  };
}
