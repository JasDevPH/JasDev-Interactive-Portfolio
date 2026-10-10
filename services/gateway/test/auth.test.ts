import { ApiError, AuthTokens, SecurityInspection, User } from '@jasdev/contracts';
import { SignJWT, decodeJwt } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { INVALID_CREDENTIALS } from '../src/auth/service.ts';
import { createRedis } from '../src/lib/redis.ts';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/lib/tokens.ts';
import { bearer, PASSWORD, refreshCookie, refreshSetCookie, uniqueEmail } from './authHelpers.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await makeTestApp({ rateLimitMax: 10_000 });
});
afterAll(async () => {
  await ctx.pool.query(`DELETE FROM users WHERE email LIKE 't-%@example.test'`);
  await ctx.close();
});

async function register(email = uniqueEmail()) {
  const res = await request(ctx.app).post('/auth/register').send({ email, password: PASSWORD });
  expect(res.status).toBe(201);
  return { email, res };
}

describe('register -> login -> me -> refresh -> logout (happy path)', () => {
  it('runs the full session lifecycle', async () => {
    const email = uniqueEmail();

    // Register: 201, access token in body, refresh token only in a hardened cookie.
    const reg = await request(ctx.app)
      .post('/auth/register')
      .send({ email: `  ${email.toUpperCase()} `, password: PASSWORD });
    expect(reg.status).toBe(201);
    expect(AuthTokens.parse(reg.body)).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    const cookieLine = refreshSetCookie(reg) ?? '';
    expect(cookieLine).toMatch(/HttpOnly/);
    expect(cookieLine).toMatch(/Secure/);
    expect(cookieLine).toMatch(/SameSite=Strict/);
    expect(cookieLine).toMatch(/Path=\/auth/);
    expect(cookieLine).toMatch(/Max-Age=604800/);
    expect(JSON.stringify(reg.body)).not.toContain(refreshCookie(reg).split('=')[1]);

    // Login with the normalized email.
    const login = await request(ctx.app).post('/auth/login').send({ email, password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.headers['cache-control']).toBe('no-store');

    // Me.
    const me = await request(ctx.app).get('/auth/me').set('Authorization', bearer(login));
    expect(me.status).toBe(200);
    expect(User.parse(me.body)).toMatchObject({ email, role: 'demo' });

    // Refresh: rotates the cookie and issues a new access token in the same family.
    const refreshed = await request(ctx.app)
      .post('/auth/refresh')
      .set('Cookie', refreshCookie(login));
    expect(refreshed.status).toBe(200);
    expect(refreshCookie(refreshed)).not.toBe(refreshCookie(login));
    expect(decodeJwt(refreshed.body.accessToken).fam).toBe(decodeJwt(login.body.accessToken).fam);
    const me2 = await request(ctx.app).get('/auth/me').set('Authorization', bearer(refreshed));
    expect(me2.status).toBe(200);

    // Logout: 204, cookie cleared, family revoked.
    const out = await request(ctx.app).post('/auth/logout').set('Cookie', refreshCookie(refreshed));
    expect(out.status).toBe(204);
    expect(refreshSetCookie(out)).toMatch(/refresh_token=;.*Expires=Thu, 01 Jan 1970/);

    // After logout, neither the refresh token nor the still-unexpired access token works.
    const again = await request(ctx.app)
      .post('/auth/refresh')
      .set('Cookie', refreshCookie(refreshed));
    expect(again.status).toBe(401);
    const meAfter = await request(ctx.app).get('/auth/me').set('Authorization', bearer(refreshed));
    expect(meAfter.status).toBe(401);
    expect(ApiError.parse(meAfter.body).error.message).toBe('Session has been revoked');
  });
});

describe('refresh token reuse detection', () => {
  it('a reused (already rotated) token returns 401 and revokes the whole family', async () => {
    const { email } = await register();
    const login = await request(ctx.app).post('/auth/login').send({ email, password: PASSWORD });
    const tokenA = refreshCookie(login);

    const rotated = await request(ctx.app).post('/auth/refresh').set('Cookie', tokenA);
    expect(rotated.status).toBe(200);
    const tokenB = refreshCookie(rotated);

    // Attacker (or a stale tab) replays token A.
    const replay = await request(ctx.app).post('/auth/refresh').set('Cookie', tokenA);
    expect(replay.status).toBe(401);
    expect(ApiError.parse(replay.body).error.message).toMatch(/reuse detected/);
    expect(refreshSetCookie(replay)).toMatch(/Expires=Thu, 01 Jan 1970/);

    // The legitimate holder of token B is logged out too...
    const victim = await request(ctx.app).post('/auth/refresh').set('Cookie', tokenB);
    expect(victim.status).toBe(401);
    // ...and B's access token stops working immediately.
    const me = await request(ctx.app).get('/auth/me').set('Authorization', bearer(rotated));
    expect(me.status).toBe(401);

    // Every token in the family is revoked; B with reason reuse_detected.
    const fam = decodeJwt(login.body.accessToken).fam as string;
    const { rows } = await ctx.pool.query<{ revoked_reason: string | null }>(
      'SELECT revoked_reason FROM refresh_tokens WHERE family_id = $1 ORDER BY created_at',
      [fam],
    );
    expect(rows.map((r) => r.revoked_reason)).toEqual(['rotated', 'reuse_detected']);
  });

  it('other sessions (families) of the same user are unaffected', async () => {
    const { email } = await register();
    const s1 = await request(ctx.app).post('/auth/login').send({ email, password: PASSWORD });
    const s2 = await request(ctx.app).post('/auth/login').send({ email, password: PASSWORD });
    await request(ctx.app).post('/auth/refresh').set('Cookie', refreshCookie(s1));
    await request(ctx.app).post('/auth/refresh').set('Cookie', refreshCookie(s1)); // reuse
    const me2 = await request(ctx.app).get('/auth/me').set('Authorization', bearer(s2));
    expect(me2.status).toBe(200);
  });

  it('two concurrent refreshes with the same token: one wins, the replay revokes the family', async () => {
    const { email } = await register();
    const login = await request(ctx.app).post('/auth/login').send({ email, password: PASSWORD });
    const [a, b] = await Promise.all([
      request(ctx.app).post('/auth/refresh').set('Cookie', refreshCookie(login)),
      request(ctx.app).post('/auth/refresh').set('Cookie', refreshCookie(login)),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 401]);
    const winner = a.status === 200 ? a : b;
    const me = await request(ctx.app).get('/auth/me').set('Authorization', bearer(winner));
    expect(me.status).toBe(401);
  });

  it('rejects unknown and missing refresh tokens', async () => {
    const unknown = await request(ctx.app)
      .post('/auth/refresh')
      .set('Cookie', 'refresh_token=nope');
    expect(unknown.status).toBe(401);
    const missing = await request(ctx.app).post('/auth/refresh');
    expect(missing.status).toBe(401);
    expect(ApiError.parse(missing.body).error.code).toBe('UNAUTHORIZED');
  });
});

describe('no user enumeration', () => {
  it('wrong password and unknown email return identical responses', async () => {
    const { email } = await register();
    const wrong = await request(ctx.app)
      .post('/auth/login')
      .send({ email, password: 'definitely-wrong-pass' });
    const unknown = await request(ctx.app)
      .post('/auth/login')
      .send({ email: uniqueEmail(), password: 'definitely-wrong-pass' });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(wrong.status);
    const strip = (b: ApiError) => ({ ...b.error, requestId: undefined });
    expect(strip(ApiError.parse(unknown.body))).toEqual(strip(ApiError.parse(wrong.body)));
    expect(ApiError.parse(wrong.body).error.message).toBe(INVALID_CREDENTIALS);
    expect(refreshSetCookie(wrong)).toBeUndefined();
    expect(refreshSetCookie(unknown)).toBeUndefined();

    const headerNames = (r: typeof wrong) =>
      Object.keys(r.headers)
        .filter((h) => !['date', 'x-request-id', 'x-response-time', 'etag'].includes(h))
        .sort();
    expect(headerNames(unknown)).toEqual(headerNames(wrong));
  });

  it('duplicate registration gets a generic 409 that does not confirm the account', async () => {
    const { email } = await register();
    const dup = await request(ctx.app).post('/auth/register').send({ email, password: PASSWORD });
    expect(dup.status).toBe(409);
    expect(ApiError.parse(dup.body).error.message).toBe('Unable to register with these details');
    expect(refreshSetCookie(dup)).toBeUndefined();
  });
});

describe('input validation', () => {
  it.each([
    ['short password', { email: uniqueEmail(), password: 'short' }],
    ['bad email', { email: 'nope', password: PASSWORD }],
    ['role escalation attempt', { email: uniqueEmail(), password: PASSWORD, role: 'admin' }],
    ['not an object', ['a', 'b']],
  ])('register rejects %s with 400', async (_label, body) => {
    const res = await request(ctx.app).post('/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(ApiError.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('access token verification', () => {
  const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? '');

  async function validClaims() {
    const { res } = await register();
    return decodeJwt(res.body.accessToken) as { sub: string; role: string; fam: string };
  }

  it('rejects an expired access token with 401', async () => {
    const c = await validClaims();
    const now = Math.floor(Date.now() / 1000);
    const expired = await new SignJWT({ role: c.role, fam: c.fam })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(c.sub)
      .setJti(crypto.randomUUID())
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt(now - 1000)
      .setExpirationTime(now - 60)
      .sign(secret);
    const res = await request(ctx.app).get('/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toBe('Bearer error="invalid_token"');
    expect(ApiError.parse(res.body).error.message).toBe('Invalid or expired access token');
  });

  it('rejects a token signed with another key, alg=none, or a wrong audience', async () => {
    const c = await validClaims();
    const base = () =>
      new SignJWT({ role: c.role, fam: c.fam })
        .setSubject(c.sub)
        .setJti(crypto.randomUUID())
        .setIssuer(JWT_ISSUER)
        .setIssuedAt()
        .setExpirationTime('5m');

    const otherKey = await base()
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience(JWT_AUDIENCE)
      .sign(new TextEncoder().encode('another-secret-that-is-32-chars-long!!'));
    const wrongAud = await base()
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('someone-else')
      .sign(secret);
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ ...c, iss: JWT_ISSUER, aud: JWT_AUDIENCE, exp: 9_999_999_999 }),
    ).toString('base64url');
    const algNone = `${header}.${payload}.x`;

    for (const token of [otherKey, wrongAud, algNone]) {
      const res = await request(ctx.app).get('/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('rejects missing or malformed Authorization headers', async () => {
    for (const value of [undefined, 'Basic abc', 'Bearer', 'Bearer not-a-jwt']) {
      const req = request(ctx.app).get('/auth/me');
      const res = await (value ? req.set('Authorization', value) : req);
      expect(res.status).toBe(401);
    }
  });
});

describe('GET /lab/security/inspect', () => {
  it('returns decoded claims, expiry, family id and active security headers', async () => {
    const { res: reg } = await register();
    const res = await request(ctx.app)
      .get('/lab/security/inspect')
      .set('Authorization', bearer(reg));
    expect(res.status).toBe(200);
    const body = SecurityInspection.parse(res.body);
    const claims = decodeJwt(reg.body.accessToken);
    expect(body.familyId).toBe(claims.fam);
    expect(body.claims).toMatchObject({ sub: claims.sub, role: 'demo', iss: JWT_ISSUER });
    expect(body.secondsRemaining).toBeGreaterThan(890);
    expect(body.secondsRemaining).toBeLessThanOrEqual(900);
    expect(body.securityHeaders).toMatchObject({
      'content-security-policy': true,
      'strict-transport-security': true,
      'x-content-type-options': true,
      'x-frame-options': true,
    });
  });

  it('requires authentication', async () => {
    const res = await request(ctx.app).get('/lab/security/inspect');
    expect(res.status).toBe(401);
  });
});

describe('login rate limiting (brute force)', () => {
  it('blocks the 6th attempt for the same IP + email, even with the right password', async () => {
    const limited = await makeTestApp({ rateLimitMax: 10_000, loginMax: 5 });
    try {
      const email = uniqueEmail();
      await request(limited.app).post('/auth/register').send({ email, password: PASSWORD });

      for (let i = 0; i < 5; i++) {
        const res = await request(limited.app)
          .post('/auth/login')
          .send({ email, password: `wrong-password-${i}` });
        expect(res.status).toBe(401);
      }
      const blocked = await request(limited.app)
        .post('/auth/login')
        .send({ email, password: PASSWORD });
      expect(blocked.status).toBe(429);
      expect(ApiError.parse(blocked.body).error.code).toBe('RATE_LIMITED');
      expect(blocked.headers['retry-after']).toBeDefined();

      // A different account from the same IP has its own bucket.
      const other = await request(limited.app)
        .post('/auth/login')
        .send({ email: uniqueEmail(), password: 'whatever-password' });
      expect(other.status).toBe(401);
    } finally {
      await limited.close();
    }
  });

  it('fails closed (503) for login while Redis is down, while other routes fail open', async () => {
    const redis = createRedis(process.env.REDIS_URL ?? '');
    redis.on('error', () => {});
    const down = await makeTestApp({ redis });
    await redis.quit();
    try {
      const login = await request(down.app)
        .post('/auth/login')
        .send({ email: uniqueEmail(), password: PASSWORD });
      expect(login.status).toBe(503);
      expect(ApiError.parse(login.body).error.code).toBe('SERVICE_UNAVAILABLE');
      const bench = await request(down.app).get('/bench/primes?n=10');
      expect(bench.status).toBe(200);
    } finally {
      await down.close();
    }
  });
});
