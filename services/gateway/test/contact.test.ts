import { ApiError } from '@jasdev/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { purgeDemoUsers } from '../src/auth/purge.ts';
import { createDb } from '../src/db/client.ts';
import { createRedis } from '../src/lib/redis.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const WEB_KEY = 'web-service-key-for-tests-0123456789abcdef';
const marker = `t-${Date.now()}`;
const msg = (over: Record<string, unknown> = {}) => ({
  topic: 'project',
  name: 'Ada Lovelace',
  email: `${marker}@example.test`,
  message: 'Loved the Lab demos, let us talk!',
  ...over,
});

let ctx: TestContext;
beforeAll(async () => {
  ctx = await makeTestApp({ rateLimitMax: 10_000, webServiceKey: WEB_KEY });
});
afterAll(async () => {
  await ctx.pool.query('DELETE FROM contact_messages WHERE email LIKE $1', [`${marker}%`]);
  await ctx.close();
});

async function stored(email = `${marker}@example.test`) {
  const { rows } = await ctx.pool.query<{ ip_hash: string; message: string }>(
    'SELECT ip_hash, message FROM contact_messages WHERE email = $1',
    [email],
  );
  return rows;
}

describe('POST /contact', () => {
  it('stores a valid message (IP kept only as a hash) and answers 202', async () => {
    const email = `${marker}-ok@example.test`;
    const res = await request(ctx.app).post('/contact').send(msg({ email }));
    expect(res.status).toBe(202);
    const rows = await stored(email);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.ip_hash).not.toContain('127.0.0.1');
  });

  it('honeypot: answers 202 exactly like success but stores nothing', async () => {
    const email = `${marker}-bot@example.test`;
    const res = await request(ctx.app)
      .post('/contact')
      .send(msg({ email, website: 'https://spam.example' }));
    expect(res.status).toBe(202);
    expect(res.text).toBe('');
    expect(await stored(email)).toHaveLength(0);
  });

  it.each([
    ['missing name', { name: '' }],
    ['bad email', { email: 'nope' }],
    ['short message', { message: 'hi' }],
    ['unknown field', { phone: '123' }],
  ])('rejects %s with 400', async (_label, over) => {
    const res = await request(ctx.app).post('/contact').send(msg(over));
    expect(res.status).toBe(400);
    expect(ApiError.parse(res.body).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('contact rate limiting', () => {
  it('limits per visitor IP forwarded by the web app (valid X-Web-Key)', async () => {
    const limited = await makeTestApp({
      rateLimitMax: 10_000,
      contactMax: 2,
      webServiceKey: WEB_KEY,
    });
    try {
      const send = (ip: string) =>
        request(limited.app)
          .post('/contact')
          .set('X-Web-Key', WEB_KEY)
          .set('X-Client-Ip', ip)
          .send(msg({ email: `${marker}-rl@example.test` }));
      expect((await send('203.0.113.7')).status).toBe(202);
      expect((await send('203.0.113.7')).status).toBe(202);
      expect((await send('203.0.113.7')).status).toBe(429);
      // A different visitor behind the same web server has their own budget.
      expect((await send('198.51.100.9')).status).toBe(202);
    } finally {
      await limited.close();
    }
  });

  it('ignores X-Client-Ip without a valid key (spoofing does not bypass the limit)', async () => {
    const limited = await makeTestApp({
      rateLimitMax: 10_000,
      contactMax: 1,
      webServiceKey: WEB_KEY,
    });
    try {
      const send = (ip: string, key?: string) => {
        const r = request(limited.app).post('/contact').set('X-Client-Ip', ip);
        return (key ? r.set('X-Web-Key', key) : r).send(
          msg({ email: `${marker}-sp@example.test` }),
        );
      };
      expect((await send('203.0.113.1')).status).toBe(202);
      expect((await send('203.0.113.2')).status).toBe(429); // header ignored: same socket IP
      expect((await send('203.0.113.3', 'wrong-key-wrong-key-wrong-key-123')).status).toBe(429);
    } finally {
      await limited.close();
    }
  });

  it('fails closed (503) when Redis is down', async () => {
    const redis = createRedis(process.env.REDIS_URL ?? '');
    redis.on('error', () => {});
    const down = await makeTestApp({ redis });
    await redis.quit();
    try {
      const res = await request(down.app).post('/contact').send(msg());
      expect(res.status).toBe(503);
      expect(ApiError.parse(res.body).error.code).toBe('SERVICE_UNAVAILABLE');
    } finally {
      await down.close();
    }
  });
});

describe('contact retention', () => {
  it('purges messages older than 90 days', async () => {
    const email = `${marker}-old@example.test`;
    await ctx.pool.query(
      `INSERT INTO contact_messages (name, email, message, ip_hash, created_at)
       VALUES ('Old', $1, 'an old message here', 'x', now() - interval '91 days'),
              ('New', $1, 'a recent message here', 'y', now() - interval '1 day')`,
      [email],
    );
    const result = await purgeDemoUsers(createDb(ctx.pool), 24);
    expect(result.contactMessages).toBeGreaterThanOrEqual(1);
    const rows = await stored(email);
    expect(rows.map((r) => r.message)).toEqual(['a recent message here']);
  });
});
