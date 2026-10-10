import { and, eq, lt, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { Db } from '../db/client.ts';
import { contactMessages, refreshTokens, users } from '../db/schema.ts';

export const PURGE_LOCK_KEY = 'lock:gateway:purge-demo-users';

/**
 * Delete demo users older than `ttlHours` (their refresh tokens cascade), plus refresh-token
 * rows that expired more than a day ago. Admin users are never touched.
 */
export async function purgeDemoUsers(
  db: Db,
  ttlHours: number,
): Promise<{ users: number; tokens: number; contactMessages: number }> {
  const deletedUsers = await db
    .delete(users)
    .where(
      and(
        eq(users.role, 'demo'),
        lt(users.createdAt, sql`now() - make_interval(hours => ${ttlHours}::int)`),
      ),
    )
    .returning({ id: users.id });
  const deletedTokens = await db
    .delete(refreshTokens)
    .where(lt(refreshTokens.expiresAt, sql`now() - interval '1 day'`))
    .returning({ id: refreshTokens.id });
  const deletedMessages = await db
    .delete(contactMessages)
    .where(lt(contactMessages.createdAt, sql`now() - interval '90 days'`))
    .returning({ id: contactMessages.id });
  return {
    users: deletedUsers.length,
    tokens: deletedTokens.length,
    contactMessages: deletedMessages.length,
  };
}

/**
 * Run the purge now and then every `intervalMinutes`. A Redis lock (SET NX PX) makes sure
 * only one gateway instance runs each round. Returns a function that stops the schedule.
 */
export function startPurgeJob({
  db,
  redis,
  logger,
  ttlHours,
  intervalMinutes,
  lockKey = PURGE_LOCK_KEY,
}: {
  db: Db;
  redis: Redis;
  logger: Logger;
  ttlHours: number;
  intervalMinutes: number;
  /** Override only to isolate tests from a running gateway holding the real lock. */
  lockKey?: string;
}): () => void {
  const intervalMs = intervalMinutes * 60_000;

  const runOnce = async () => {
    try {
      const got = await redis.set(
        lockKey,
        String(process.pid),
        'PX',
        Math.floor(intervalMs / 2),
        'NX',
      );
      if (got !== 'OK') return;
      const result = await purgeDemoUsers(db, ttlHours);
      logger.info({ ...result, ttlHours }, 'demo user purge complete');
    } catch (err) {
      logger.warn({ err }, 'demo user purge failed (will retry next round)');
    }
  };

  // The client has no offline queue, so the first round must wait until Redis is connected.
  if (redis.status === 'ready') void runOnce();
  else redis.once('ready', () => void runOnce());
  const timer = setInterval(() => void runOnce(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
