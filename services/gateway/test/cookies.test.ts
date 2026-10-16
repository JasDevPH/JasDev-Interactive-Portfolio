import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PASSWORD, refreshCookie, refreshSetCookie, uniqueEmail } from './authHelpers.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const ALLOWED = 'http://localhost:5173'; // in CORS_ORIGINS (.env.example)
const EVIL = 'https://evil.example';

let strict: TestContext;
let crossSite: TestContext;

beforeAll(async () => {
  strict = await makeTestApp();
  // Production on platform domains: frontends (*.vercel.app) and API (*.up.railway.app) differ.
  crossSite = await makeTestApp({ cookie: { sameSite: 'none', partitioned: true } });
});

afterAll(async () => {
  await strict.pool.query(`DELETE FROM users WHERE email LIKE 't-%@example.test'`);
  await Promise.all([strict.close(), crossSite.close()]);
});

const register = (ctx: TestContext) =>
  request(ctx.app).post('/auth/register').send({ email: uniqueEmail(), password: PASSWORD });

describe('refresh cookie attributes', () => {
  it('defaults to SameSite=Strict, host-only, not partitioned', async () => {
    const line = refreshSetCookie(await register(strict)) ?? '';
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/Secure/i);
    expect(line).toMatch(/SameSite=Strict/i);
    expect(line).toMatch(/Path=\/auth/);
    expect(line).not.toMatch(/Partitioned/i);
    expect(line).not.toMatch(/Domain=/i);
  });

  it('cross-site mode sets SameSite=None; Secure; Partitioned (still HttpOnly, /auth only)', async () => {
    const line = refreshSetCookie(await register(crossSite)) ?? '';
    expect(line).toMatch(/SameSite=None/i);
    expect(line).toMatch(/Secure/i);
    expect(line).toMatch(/Partitioned/i);
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/Path=\/auth/);
  });

  it('logout clears the cookie with the same attributes (else browsers keep the partitioned one)', async () => {
    const reg = await register(crossSite);
    const res = await request(crossSite.app).post('/auth/logout').set('Cookie', refreshCookie(reg));
    expect(res.status).toBe(204);
    const line = refreshSetCookie(res) ?? '';
    expect(line).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(line).toMatch(/SameSite=None/i);
    expect(line).toMatch(/Partitioned/i);
  });
});

describe('CSRF with SameSite=None: the Origin allowlist is the guard', () => {
  it('a foreign site cannot use the cookie, and the session survives the attempt', async () => {
    const cookie = refreshCookie(await register(crossSite));

    const attack = await request(crossSite.app)
      .post('/auth/refresh')
      .set('Origin', EVIL)
      .set('Cookie', cookie);
    expect(attack.status).toBe(403);
    expect(attack.headers['access-control-allow-origin']).toBeUndefined();
    expect(refreshSetCookie(attack)).toBeUndefined();

    // Not consumed: the real frontend can still rotate it (no reuse detection triggered).
    const real = await request(crossSite.app)
      .post('/auth/refresh')
      .set('Origin', ALLOWED)
      .set('Cookie', cookie);
    expect(real.status).toBe(200);
    expect(real.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(real.headers['access-control-allow-credentials']).toBe('true');
  });

  it.each(['/auth/logout', '/auth/lab/simulate-theft'])(
    '%s also refuses foreign origins',
    async (path) => {
      const cookie = refreshCookie(await register(crossSite));
      const res = await request(crossSite.app).post(path).set('Origin', EVIL).set('Cookie', cookie);
      expect(res.status).toBe(403);
    },
  );
});
