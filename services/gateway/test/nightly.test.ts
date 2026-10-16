import { randomUUID } from 'node:crypto';

import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDb, createPool, type Db } from '../src/db/client.ts';
import { purgeDemoPayments, startNightlyJob, utcDay } from '../src/jobs/nightly.ts';
import { createRedis } from '../src/lib/redis.ts';

const pool = createPool(process.env.DATABASE_URL ?? '');
const db = createDb(pool);
const redis = createRedis(process.env.REDIS_URL ?? '');
const logger = pino({ level: 'silent' });
const marker = `cs_test_nightly_${randomUUID().slice(0, 8)}`;
const lockPrefix = `lock:test:nightly:${randomUUID()}`;

async function insertOrder(ageDays: number): Promise<string> {
  const session = `${marker}_${randomUUID().slice(0, 8)}`;
  await pool.query(
    `INSERT INTO orders (id, tier, amount_cents, currency, stripe_session_id, created_at)
     VALUES (gen_random_uuid(), 'coffee', 500, 'usd', $1, now() - make_interval(days => $2::int))`,
    [session, ageDays],
  );
  await pool.query(
    `INSERT INTO stripe_events (id, type, stripe_session_id, received_at)
     VALUES ($1, 'checkout.session.completed', $2, now() - make_interval(days => $3::int))`,
    [`evt_${session}`, session, ageDays],
  );
  return session;
}

async function exists(session: string) {
  const o = await pool.query('SELECT 1 FROM orders WHERE stripe_session_id = $1', [session]);
  const e = await pool.query('SELECT 1 FROM stripe_events WHERE stripe_session_id = $1', [session]);
  return { order: o.rowCount === 1, event: e.rowCount === 1 };
}

beforeAll(async () => {
  if (redis.status !== 'ready') await new Promise((r) => redis.once('ready', r));
});
afterAll(async () => {
  await pool.query('DELETE FROM stripe_events WHERE stripe_session_id LIKE $1', [`${marker}%`]);
  await pool.query('DELETE FROM orders WHERE stripe_session_id LIKE $1', [`${marker}%`]);
  const keys = await redis.keys(`${lockPrefix}:*`);
  if (keys.length) await redis.del(...keys);
  await Promise.allSettled([pool.end(), redis.quit()]);
});

describe('purgeDemoPayments', () => {
  it('deletes orders and webhook event ids older than the retention, keeps recent ones', async () => {
    const old = await insertOrder(31);
    const recent = await insertOrder(2);
    await purgeDemoPayments(db, 30);
    expect(await exists(old)).toEqual({ order: false, event: false });
    expect(await exists(recent)).toEqual({ order: true, event: true });
  });
});

describe('startNightlyJob', () => {
  const job = (at: string, over: { db?: Db; prefix?: string } = {}) =>
    startNightlyJob({
      db: over.db ?? db,
      redis,
      logger,
      hourUtc: 18,
      retentionDays: 30,
      checkEveryMs: 3_600_000,
      now: () => new Date(at),
      lockPrefix: over.prefix ?? lockPrefix,
    });

  it('waits for the configured UTC hour', async () => {
    const j = job('2026-10-16T17:59:00Z');
    expect(await j.tick()).toBe(false);
    j.stop();
  });

  it('runs exactly once per UTC day across instances', async () => {
    const a = job('2026-10-16T18:05:00Z');
    const b = job('2026-10-16T21:00:00Z');
    const old = await insertOrder(40);
    const results = await Promise.all([a.tick(), b.tick()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await a.tick()).toBe(false);
    expect((await exists(old)).order).toBe(false);
    // The next day runs again.
    const next = job('2026-10-17T18:00:00Z');
    expect(await next.tick()).toBe(true);
    for (const j of [a, b, next]) j.stop();
  });

  it('releases the day lock after a failure so a later check retries', async () => {
    const prefix = `${lockPrefix}:retry`;
    const broken = {
      delete: () => {
        throw new Error('db down');
      },
    } as unknown as Db;
    const failing = job('2026-10-16T19:00:00Z', { db: broken, prefix });
    expect(await failing.tick()).toBe(false);
    expect(await redis.exists(`${prefix}:${utcDay(new Date('2026-10-16T19:00:00Z'))}`)).toBe(0);
    const healthy = job('2026-10-16T19:15:00Z', { prefix });
    expect(await healthy.tick()).toBe(true);
    failing.stop();
    healthy.stop();
  });
});
