import type { Logger } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { purgeDemoUsers, startPurgeJob } from '../src/auth/purge.ts';
import { createDb, createPool } from '../src/db/client.ts';
import { readCookie } from '../src/lib/cookies.ts';
import { createRedis } from '../src/lib/redis.ts';
import { hashToken, newRefreshToken } from '../src/lib/tokens.ts';
import { uniqueEmail } from './authHelpers.ts';

describe('purgeDemoUsers', () => {
  const pool = createPool(process.env.DATABASE_URL ?? '');
  const db = createDb(pool);

  beforeAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE 't-%@example.test'`);
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE 't-%@example.test'`);
    await pool.end();
  });

  async function insertUser(role: 'demo' | 'admin', ageHours: number): Promise<string> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, role, created_at)
       VALUES ($1, 'x', $2, now() - make_interval(hours => $3::int)) RETURNING id`,
      [uniqueEmail(), role, ageHours],
    );
    return rows[0]?.id ?? '';
  }

  it('deletes only demo users older than the TTL, cascading their tokens', async () => {
    const oldDemo = await insertUser('demo', 25);
    const freshDemo = await insertUser('demo', 1);
    const oldAdmin = await insertUser('admin', 100);
    await pool.query(
      `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
       VALUES ($1, gen_random_uuid(), $2, now() + interval '7 days')`,
      [oldDemo, hashToken(newRefreshToken())],
    );

    const result = await purgeDemoUsers(db, 24);
    expect(result.users).toBeGreaterThanOrEqual(1);

    const { rows } = await pool.query<{ id: string }>(
      'SELECT id FROM users WHERE id = ANY($1::uuid[])',
      [[oldDemo, freshDemo, oldAdmin]],
    );
    expect(rows.map((r) => r.id).sort()).toEqual([freshDemo, oldAdmin].sort());
    const tokens = await pool.query('SELECT 1 FROM refresh_tokens WHERE user_id = $1', [oldDemo]);
    expect(tokens.rowCount).toBe(0);
  });

  it('removes refresh-token rows that expired more than a day ago', async () => {
    const user = await insertUser('demo', 1);
    await pool.query(
      `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
       VALUES ($1, gen_random_uuid(), $2, now() - interval '2 days'),
              ($1, gen_random_uuid(), $3, now() + interval '1 day')`,
      [user, hashToken(newRefreshToken()), hashToken(newRefreshToken())],
    );
    await purgeDemoUsers(db, 24);
    const { rowCount } = await pool.query('SELECT 1 FROM refresh_tokens WHERE user_id = $1', [
      user,
    ]);
    expect(rowCount).toBe(1);
  });
});

describe('startPurgeJob', () => {
  type Call = { level: string; msg: string };

  function fakeLogger(calls: Call[]) {
    const log = (level: string) => (_obj: unknown, msg: string) => calls.push({ level, msg });
    return { info: log('info'), warn: log('warn'), error: log('error') } as unknown as Logger;
  }

  async function waitFor(pred: () => boolean, ms = 5_000) {
    const end = Date.now() + ms;
    while (!pred()) {
      if (Date.now() > end) throw new Error('timed out waiting');
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  it('runs its first round after Redis connects (regression: started before ready)', async () => {
    const lockKey = `lock:test:purge:${crypto.randomUUID()}`;
    const pool = createPool(process.env.DATABASE_URL ?? '');
    const redis = createRedis(process.env.REDIS_URL ?? '');
    redis.on('error', () => {});
    expect(redis.status).not.toBe('ready'); // still connecting, like at process start
    const calls: Call[] = [];
    try {
      const stop = startPurgeJob({
        db: createDb(pool),
        redis,
        logger: fakeLogger(calls),
        ttlHours: 24,
        intervalMinutes: 15,
        lockKey,
      });
      await waitFor(() => calls.length > 0);
      stop();
      expect(calls).toEqual([{ level: 'info', msg: 'demo user purge complete' }]);
    } finally {
      await redis.del(lockKey);
      await Promise.allSettled([pool.end(), redis.quit()]);
    }
  });

  it('lets only one instance run a round (Redis lock)', async () => {
    const lockKey = `lock:test:purge:${crypto.randomUUID()}`;
    const pool = createPool(process.env.DATABASE_URL ?? '');
    const redis = createRedis(process.env.REDIS_URL ?? '');
    redis.on('error', () => {});
    await new Promise<void>((r) => redis.once('ready', () => r()));
    await redis.del(lockKey);
    const calls: Call[] = [];
    try {
      const opts = {
        db: createDb(pool),
        redis,
        logger: fakeLogger(calls),
        ttlHours: 24,
        intervalMinutes: 15,
        lockKey,
      };
      const stops = [startPurgeJob(opts), startPurgeJob(opts), startPurgeJob(opts)];
      await waitFor(() => calls.length > 0);
      await new Promise((r) => setTimeout(r, 300));
      stops.forEach((s) => s());
      expect(calls.filter((c) => c.msg === 'demo user purge complete')).toHaveLength(1);
    } finally {
      await redis.del(lockKey);
      await Promise.allSettled([pool.end(), redis.quit()]);
    }
  });
});

describe('readCookie', () => {
  it.each([
    ['a=1; refresh_token=abc; b=2', 'abc'],
    ['refresh_token=a%2Bb', 'a+b'],
    ['refresh_token=', undefined],
    ['other=1', undefined],
    ['refresh_token=%E0%A4%A', undefined],
    ['xrefresh_token=1', undefined],
  ])('%s -> %s', (header, expected) => {
    expect(readCookie(header, 'refresh_token')).toBe(expected);
  });

  it('handles a missing header', () => {
    expect(readCookie(undefined, 'refresh_token')).toBeUndefined();
  });
});
