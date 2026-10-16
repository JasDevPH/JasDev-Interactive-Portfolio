import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { requestContext } from '../src/middleware/requestContext.ts';
import { requireHuman, SITEVERIFY_URL } from '../src/middleware/turnstile.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const logger = pino({ level: 'silent' });

/** Minimal app: the middleware in front of a handler that answers 200. */
function appWith(fetchImpl: typeof fetch, secret: string | undefined = 'test-secret') {
  const app = express();
  app.use(requestContext());
  app.post('/guarded', requireHuman({ secret, logger, fetchImpl }), (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}

const siteverify = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe('requireHuman (Turnstile)', () => {
  it('passes a token that siteverify accepts, sending secret, token and IP', async () => {
    const fetchImpl = siteverify({ success: true });
    const res = await request(appWith(fetchImpl))
      .post('/guarded')
      .set('X-Turnstile-Token', 'tok-123');
    expect(res.status).toBe(200);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(SITEVERIFY_URL);
    const sent = init?.body as URLSearchParams;
    expect(sent.get('secret')).toBe('test-secret');
    expect(sent.get('response')).toBe('tok-123');
    expect(sent.get('remoteip')).toBeTruthy();
    expect(sent.get('idempotency_key')).toBeTruthy();
  });

  it('403 without a token, and never calls Cloudflare', async () => {
    const fetchImpl = siteverify({ success: true });
    const res = await request(appWith(fetchImpl)).post('/guarded');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('403 when siteverify rejects the token (expired or reused)', async () => {
    const fetchImpl = siteverify({ success: false, 'error-codes': ['timeout-or-duplicate'] });
    const res = await request(appWith(fetchImpl)).post('/guarded').set('X-Turnstile-Token', 't');
    expect(res.status).toBe(403);
  });

  it('fails closed with 503 when siteverify is unreachable or errors', async () => {
    const down = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    expect(
      (await request(appWith(down)).post('/guarded').set('X-Turnstile-Token', 't')).status,
    ).toBe(503);
    const http500 = siteverify({}, 500);
    expect(
      (await request(appWith(http500)).post('/guarded').set('X-Turnstile-Token', 't')).status,
    ).toBe(503);
  });

  it('is a no-op when no secret is configured', async () => {
    const fetchImpl = siteverify({ success: false });
    const res = await request(appWith(fetchImpl, '')).post('/guarded');
    expect(res.status).toBe(200);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('Turnstile on the gateway routes', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await makeTestApp({ turnstileSecret: 'test-secret' });
  });
  afterAll(async () => ctx.close());

  it.each(['/auth/register', '/contact', '/payments/checkout-session'])(
    '%s requires a token',
    async (path) => {
      const res = await request(ctx.app).post(path).send({});
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    },
  );

  it('the browser may send the token header cross-origin (CORS preflight)', async () => {
    const origin = ctx.config.corsOrigins[0]!;
    const res = await request(ctx.app)
      .options('/payments/checkout-session')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-turnstile-token');
    expect(res.headers['access-control-allow-headers']?.toLowerCase()).toContain(
      'x-turnstile-token',
    );
  });

  it('login and other routes are not gated', async () => {
    const res = await request(ctx.app).post('/auth/login').send({});
    expect(res.status).not.toBe(403);
  });
});
