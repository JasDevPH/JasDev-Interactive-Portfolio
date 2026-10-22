import { ApiError } from '@jasdev/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { makeTestApp, type TestContext } from './helpers.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await makeTestApp({ rateLimitMax: 1000 });
});
afterAll(() => ctx.close());

describe('security headers (helmet)', () => {
  it('sets hardening headers and hides the framework', async () => {
    const res = await request(ctx.app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('CORS allowlist', () => {
  it('allows a listed origin with credentials and exposed headers', async () => {
    const origin = ctx.config.corsOrigins[0] ?? '';
    const res = await request(ctx.app).get('/health').set('Origin', origin);
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-expose-headers']).toContain('RateLimit-Remaining');
  });

  it('answers a preflight from a listed origin', async () => {
    const origin = ctx.config.corsOrigins[0] ?? '';
    const res = await request(ctx.app)
      .options('/bench/primes')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'GET');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
  });

  it.each(['https://evil.example', 'http://localhost:3000.evil.example', 'null'])(
    'rejects disallowed origin %s with 403 and no allow-origin header',
    async (origin) => {
      const res = await request(ctx.app).get('/health').set('Origin', origin);
      expect(res.status).toBe(403);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(ApiError.parse(res.body).error.code).toBe('FORBIDDEN');
    },
  );

  it('allows requests without an Origin header (curl, server-to-server)', async () => {
    const res = await request(ctx.app).get('/health');
    expect(res.status).toBe(200);
  });
});

describe('request id', () => {
  it('echoes a well-formed incoming X-Request-Id', async () => {
    const res = await request(ctx.app).get('/health').set('X-Request-Id', 'trace-abc_123');
    expect(res.headers['x-request-id']).toBe('trace-abc_123');
  });

  it('replaces a malformed or oversized X-Request-Id', async () => {
    for (const bad of ['<script>', 'a'.repeat(200), 'with space']) {
      const res = await request(ctx.app).get('/health').set('X-Request-Id', bad);
      expect(res.headers['x-request-id']).not.toBe(bad);
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});

describe('errors', () => {
  it('returns 404 in the standard shape for unknown routes', async () => {
    const res = await request(ctx.app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(ApiError.parse(res.body).error.code).toBe('NOT_FOUND');
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await request(ctx.app)
      .post('/bench/primes')
      .set('Content-Type', 'application/json')
      .send('{"n": ');
    expect(res.status).toBe(400);
    expect(ApiError.parse(res.body).error.code).toBe('BAD_REQUEST');
  });

  it('returns 413 for a body over the JSON limit', async () => {
    const res = await request(ctx.app)
      .post('/bench/primes')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(200 * 1024) }));
    expect(res.status).toBe(413);
    expect(ApiError.parse(res.body).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects Brotli-encoded bodies before parsing (CVE-2026-111497)', async () => {
    for (const encoding of ['br', 'gzip, br', 'BR']) {
      const res = await request(ctx.app)
        .post('/bench/primes')
        .set('Content-Type', 'application/json')
        .set('Content-Encoding', encoding)
        .send(Buffer.from([0x0b, 0x02, 0x80]));
      expect(res.status).toBe(400);
      expect(ApiError.parse(res.body).error.code).toBe('BAD_REQUEST');
    }
  });

  it('still parses plain JSON bodies', async () => {
    // Parsed fine, then no POST route: 404 rather than a 400 from the encoding check.
    const res = await request(ctx.app)
      .post('/bench/primes')
      .set('Content-Type', 'application/json')
      .send({ n: 10 });
    expect(res.status).toBe(404);
  });

  it('never leaks stack traces', async () => {
    const res = await request(ctx.app)
      .post('/bench/primes')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(JSON.stringify(res.body)).not.toMatch(/at .+\.ts:\d+/);
  });
});
