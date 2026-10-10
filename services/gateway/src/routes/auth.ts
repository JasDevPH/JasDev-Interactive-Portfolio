import { createHash } from 'node:crypto';

import {
  Credentials,
  type AuthTokens,
  type TheftSimulation,
  type TheftStep,
} from '@jasdev/contracts';
import { Router, type Request, type RequestHandler, type Response } from 'express';

import type { AuthService, Session } from '../auth/service.ts';
import {
  readCookie,
  REFRESH_COOKIE,
  refreshCookieOptions,
  type RefreshCookieConfig,
} from '../lib/cookies.ts';
import { HttpError } from '../lib/errors.ts';
import type { TokenService } from '../lib/tokens.ts';
import { getAuth } from '../middleware/requireAuth.ts';

export type AuthRouterDeps = {
  auth: AuthService;
  tokens: TokenService;
  requireAuth: RequestHandler;
  loginLimiter: RequestHandler;
  registerLimiter: RequestHandler;
  theftLimiter: RequestHandler;
  cookie: RefreshCookieConfig;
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
  const cookieOpts = refreshCookieOptions(deps.cookie);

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

  /**
   * Lab: demonstrates reuse detection with the caller's own session and the real rotation
   * code. Lives under /auth because the refresh cookie is scoped to that path.
   */
  router.post('/auth/lab/simulate-theft', deps.theftLimiter, async (req, res) => {
    const stolen = readCookie(req.get('cookie'), REFRESH_COOKIE);
    if (!stolen) throw new HttpError('UNAUTHORIZED', 'Log in first: no refresh token to steal');

    // 1. The legitimate user refreshes: token #1 is rotated into token #2.
    const userSession = await deps.auth.refresh(stolen); // 401s here if the session is gone
    const steps: TheftStep[] = [
      {
        actor: 'user',
        action: 'Refreshes with token #1',
        status: 200,
        result: 'Rotated: token #1 revoked, token #2 issued',
      },
    ];

    const attempt = async (raw: string): Promise<{ status: number; message: string }> => {
      try {
        await deps.auth.refresh(raw);
        return { status: 200, message: 'Accepted (this should never happen)' };
      } catch (err) {
        if (err instanceof HttpError) return { status: err.status, message: err.message };
        throw err;
      }
    };

    // 2. The attacker replays the stolen token #1, which was already rotated.
    const attacker = await attempt(stolen);
    steps.push({
      actor: 'attacker',
      action: 'Replays stolen token #1',
      status: attacker.status,
      result: attacker.message,
    });

    // 3. The legitimate user's token #2 is now dead too: the whole family was revoked.
    const victim = await attempt(userSession.refreshToken);
    steps.push({
      actor: 'user',
      action: 'Refreshes with token #2',
      status: victim.status,
      result: victim.message,
    });

    clearRefreshCookie(res);
    res.setHeader('Cache-Control', 'no-store');
    const body: TheftSimulation = { familyId: userSession.familyId, steps };
    res.json(body);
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
