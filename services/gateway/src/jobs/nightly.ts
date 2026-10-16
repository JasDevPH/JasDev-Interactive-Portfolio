import { lt, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { Db } from '../db/client.ts';
import { orders, stripeEvents } from '../db/schema.ts';

export const NIGHTLY_LOCK_PREFIX = 'lock:gateway:nightly';

/**
 * Delete Lab payment data older than `retentionDays`: test-mode orders and the webhook
 * event ids recorded for idempotency (Stripe stops retrying an event after 3 days).
 */
export async function purgeDemoPayments(
  db: Db,
  retentionDays: number,
): Promise<{ orders: number; stripeEvents: number }> {
  const cutoff = sql`now() - make_interval(days => ${retentionDays}::int)`;
  const deletedOrders = await db
    .delete(orders)
    .where(lt(orders.createdAt, cutoff))
    .returning({ id: orders.id });
  const deletedEvents = await db
    .delete(stripeEvents)
    .where(lt(stripeEvents.receivedAt, cutoff))
    .returning({ id: stripeEvents.id });
  return { orders: deletedOrders.length, stripeEvents: deletedEvents.length };
}

/** Today's date in UTC (YYYY-MM-DD), the key that makes the job run once per day. */
export const utcDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Run the cleanup once a night, at or after `hourUtc`. Every `checkEveryMs` each instance
 * checks the hour; the first to SET NX the day's Redis lock runs it, so it happens exactly
 * once per day across instances and restarts. A failed run releases the lock to retry.
 * Returns a function that stops the schedule.
 */
export function startNightlyJob({
  db,
  redis,
  logger,
  hourUtc,
  retentionDays,
  checkEveryMs = 15 * 60_000,
  now = () => new Date(),
  lockPrefix = NIGHTLY_LOCK_PREFIX,
}: {
  db: Db;
  redis: Redis;
  logger: Logger;
  hourUtc: number;
  retentionDays: number;
  checkEveryMs?: number;
  now?: () => Date;
  /** Override only to isolate tests from a running gateway holding the real lock. */
  lockPrefix?: string;
}): { stop: () => void; tick: () => Promise<boolean> } {
  /** True when this call ran the cleanup. */
  const tick = async (): Promise<boolean> => {
    const at = now();
    if (at.getUTCHours() < hourUtc) return false;
    const lock = `${lockPrefix}:${utcDay(at)}`;
    try {
      const got = await redis.set(lock, String(process.pid), 'EX', 2 * 86_400, 'NX');
      if (got !== 'OK') return false;
    } catch (err) {
      logger.warn({ err }, 'nightly cleanup: redis unavailable (will retry)');
      return false;
    }
    try {
      const result = await purgeDemoPayments(db, retentionDays);
      logger.info({ ...result, retentionDays }, 'nightly cleanup complete');
      return true;
    } catch (err) {
      logger.error({ err }, 'nightly cleanup failed (will retry)');
      await redis.del(lock).catch(() => {});
      return false;
    }
  };

  const timer = setInterval(() => void tick(), checkEveryMs);
  timer.unref();
  return { stop: () => clearInterval(timer), tick };
}
