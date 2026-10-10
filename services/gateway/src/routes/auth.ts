import { createHash } from 'node:crypto';

import { Credentials, type AuthTokens } from '@jasdev/contracts';
import { Router, type Request, type RequestHandler, type Response } from 'express';

import type { AuthService, Session } from '../auth/service.ts';
import { readCookie, REFRESH_COOKIE, refreshCookieOptions } from '../lib/cookies.ts';
import { HttpError } from '../lib/errors.ts';
import type { TokenService } from '../lib/tokens.ts';
import { getAuth } from '../middleware/requireAuth.ts';

export type AuthRouterDeps = {
  auth: AuthService;
  tokens: TokenService;
  requireAuth: RequestHandler;
  loginLimiter: RequestHandler;
  registerLimiter: RequestHandler;
  cookieDomain: string | undefined;
  refreshTtlDays: number;
};

/** Rate-limit bucket for login: client IP + hashed normalized email. */
export function loginLimitKey(req: Request): string {
  const body = req.body as { email?: unknown } | undefined;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const emailHash = createHash('sha256').update(email).digest('hex').slice(0, 16);
  return `${req.ip ?? 'unknown'}:${emailHash}`;
}

function parseCredentials(body: unknown) {
  const parsed = Credentials.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(
      'VALIDATION_ERROR',
      `${issue?.path.join('.') || 'body'}: ${issue?.message ?? 'invalid body'}`,
    );
  }
  return parsed.data;
}

export function authRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const cookieOpts = refreshCookieOptions(deps.cookieDomain);

  const sendSession = (res: Response, status: number, session: Session) => {
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...cookieOpts,
      maxAge: deps.refreshTtlDays * 86_400_000,
    });
    res.setHeader('Cache-Control', 'no-store');
    const body: AuthTokens = {
      accessToken: session.accessToken,
      tokenType: 'Bearer',
      expiresIn: deps.tokens.accessTtlSeconds,
    };
    res.status(status).json(body);
  };

  const clearRefreshCookie = (res: Response) => res.clearCookie(REFRESH_COOKIE, cookieOpts);

  router.post('/auth/register', deps.registerLimiter, async (req, res) => {
    const { session } = await deps.auth.register(parseCredentials(req.body));
    sendSession(res, 201, session);
  });

  router.post('/auth/login', deps.loginLimiter, async (req, res) => {
    const session = await deps.auth.login(parseCredentials(req.body));
    sendSession(res, 200, session);
  });

  router.post('/auth/refresh', async (req, res) => {
    const raw = readCookie(req.get('cookie'), REFRESH_COOKIE);
    if (!raw) throw new HttpError('UNAUTHORIZED', 'Missing refresh token');
    try {
      sendSession(res, 200, await deps.auth.refresh(raw));
    } catch (err) {
      clearRefreshCookie(res);
      throw err;
    }
  });

  router.post('/auth/logout', async (req, res) => {
    const raw = readCookie(req.get('cookie'), REFRESH_COOKIE);
    if (!raw) throw new HttpError('UNAUTHORIZED', 'Missing refresh token');
    await deps.auth.logout(raw);
    clearRefreshCookie(res);
    res.status(204).end();
  });

  router.get('/auth/me', deps.requireAuth, async (_req, res) => {
    const user = await deps.auth.getUser(getAuth(res).sub);
    if (!user) throw new HttpError('UNAUTHORIZED', 'User no longer exists');
    res.setHeader('Cache-Control', 'no-store');
    res.json(user);
  });

  return router;
}
