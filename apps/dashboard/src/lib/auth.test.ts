import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { admin, GW, tokens, unauthorized } from '@/mocks/handlers';
import { server } from '@/test/setup';

import { ApiRequestError, AuthClient } from './auth';

describe('AuthClient', () => {
  it('logs in an admin, keeps the token in memory and sends it as a bearer', async () => {
    let seen = '';
    server.use(
      http.get(`${GW}/admin/orders`, ({ request }) => {
        seen = request.headers.get('authorization') ?? '';
        return HttpResponse.json([]);
      }),
    );
    const auth = new AuthClient(GW);
    await auth.login('admin@example.test', 'correct horse battery');
    expect(auth.getSession()).toEqual({ mode: 'admin', user: admin });
    await auth.fetch('/admin/orders');
    expect(seen).toBe('Bearer access-1');
    expect(JSON.stringify(localStorage)).not.toContain('access-1');
    expect(JSON.stringify(sessionStorage)).not.toContain('access-1');
  });

  it('refuses non-admin accounts and signs them out again', async () => {
    let loggedOut = false;
    server.use(
      http.get(`${GW}/auth/me`, () => HttpResponse.json({ ...admin, role: 'demo' })),
      http.post(`${GW}/auth/logout`, () => {
        loggedOut = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const auth = new AuthClient(GW);
    const err = await auth
      .login('demo@example.test', 'correct horse battery')
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect((err as ApiRequestError).code).toBe('NOT_ADMIN');
    expect(loggedOut).toBe(true);
    expect(auth.getSession()).toBeNull();
  });

  it('surfaces the gateway error on a wrong password', async () => {
    server.use(http.post(`${GW}/auth/login`, () => unauthorized()));
    const err = (await new AuthClient(GW)
      .login('a@b.test', 'wrong password!!')
      .catch((e: unknown) => e)) as ApiRequestError;
    expect(err.status).toBe(401);
    expect(err.code).toBe('UNAUTHORIZED');
  });

  it('on 401, refreshes once (single-flight) for parallel requests and retries them', async () => {
    let refreshes = 0;
    const authHeaders: string[] = [];
    server.use(
      http.post(`${GW}/auth/refresh`, async () => {
        refreshes++;
        await new Promise((r) => setTimeout(r, 20));
        return HttpResponse.json(tokens(2));
      }),
      http.get(`${GW}/admin/projects`, ({ request }) => {
        const h = request.headers.get('authorization') ?? '';
        authHeaders.push(h);
        return h === 'Bearer access-2' ? HttpResponse.json([]) : unauthorized();
      }),
    );
    const auth = new AuthClient(GW);
    await auth.login('admin@example.test', 'correct horse battery');

    const results = await Promise.all([1, 2, 3].map(() => auth.fetch('/admin/projects')));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    // Rotating refresh tokens + reuse detection: a second parallel refresh would revoke the family.
    expect(refreshes).toBe(1);
    expect(authHeaders.filter((h) => h === 'Bearer access-2')).toHaveLength(3);
  });

  it('ends the admin session when the refresh is rejected', async () => {
    server.use(http.get(`${GW}/admin/orders`, () => unauthorized()));
    const auth = new AuthClient(GW);
    await auth.login('admin@example.test', 'correct horse battery');
    const res = await auth.fetch('/admin/orders');
    expect(res.status).toBe(401);
    expect(auth.getSession()).toBeNull();
  });

  it('restores an admin session from the refresh cookie on reload', async () => {
    server.use(http.post(`${GW}/auth/refresh`, () => HttpResponse.json(tokens(7))));
    const auth = new AuthClient(GW);
    expect(await auth.restore()).toEqual({ mode: 'admin', user: admin });
  });

  it('demo mode survives a reload (per tab) and needs no gateway session', async () => {
    new AuthClient(GW).enterDemo();
    const reloaded = new AuthClient(GW);
    expect(await reloaded.restore()).toEqual({ mode: 'demo' });
    await reloaded.logout();
    expect(await new AuthClient(GW).restore()).toBeNull();
  });
});
