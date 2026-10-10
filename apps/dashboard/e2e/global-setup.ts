import { execFileSync } from 'node:child_process';

/**
 * Local runs share one client IP with every earlier run, so the gateway's per-IP limits (login
 * 5/15min, register 10/h) would trip on reruns. Reset those buckets in the local compose Redis,
 * the same way a test DB is reset. CI starts from a fresh stack.
 */
export default function globalSetup() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    throw new Error(
      'ADMIN_EMAIL / ADMIN_PASSWORD missing: set them in .env and run make seed-admin',
    );
  }
  if (process.env.CI) return;
  try {
    execFileSync(
      'docker',
      [
        'exec',
        'jasdev-redis-1',
        'sh',
        '-c',
        "redis-cli --scan --pattern 'rl:gateway:*' | xargs -r redis-cli DEL > /dev/null",
      ],
      { stdio: 'ignore', timeout: 10_000 },
    );
  } catch {
    console.warn('e2e: could not reset local rate-limit buckets (is the compose stack up?)');
  }
}
