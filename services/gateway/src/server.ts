import { createApp } from './app.ts';
import { startPurgeJob } from './auth/purge.ts';
import { ConfigError, loadConfig } from './config/env.ts';
import { createDb, createPool } from './db/client.ts';
import { startNightlyJob } from './jobs/nightly.ts';
import { createLogger } from './lib/logger.ts';
import { createRedis } from './lib/redis.ts';
import { flushSentry, initSentry } from './lib/sentry.ts';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function main(): void {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(err.message);
      process.exit(1);
    }
    throw err;
  }

  const logger = createLogger(config.logLevel);
  if (initSentry({ ...config.sentry, environment: config.nodeEnv })) {
    logger.info('sentry error tracking on');
  }
  const pool = createPool(config.databaseUrl);
  const redis = createRedis(config.redisUrl);

  pool.on('error', (err) => logger.error({ err }, 'postgres pool error'));
  redis.on('error', (err) => logger.warn({ err: err.message }, 'redis error'));

  const app = createApp({ config, logger, pool, redis });
  const db = createDb(pool);
  const stopPurge = startPurgeJob({
    db,
    redis,
    logger,
    ttlHours: config.purge.demoUserTtlHours,
    intervalMinutes: config.purge.intervalMinutes,
  });
  const nightly = startNightlyJob({
    db,
    redis,
    logger,
    hourUtc: config.purge.nightlyHourUtc,
    retentionDays: config.purge.paymentRetentionDays,
  });
  const server = app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'gateway listening');
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    stopPurge();
    nightly.stop();

    const force = setTimeout(() => {
      logger.error('graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();

    // Stop accepting connections, let in-flight requests finish, then close dependencies.
    server.close(async (err) => {
      if (err) logger.error({ err }, 'error closing http server');
      server.closeIdleConnections();
      await Promise.allSettled([pool.end(), redis.quit(), flushSentry()]);
      logger.info('shutdown complete');
      process.exit(err ? 1 : 0);
    });
    server.closeIdleConnections();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
