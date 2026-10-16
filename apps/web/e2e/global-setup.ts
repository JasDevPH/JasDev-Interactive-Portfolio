import { execFileSync } from 'node:child_process';

/**
 * Local e2e runs share one client IP with every earlier run, so the gateway's per-IP limits
 * (checkout 10/10min, register 10/h, Lab demo 20/min, 120/min on each service) would trip on reruns. Reset those
 * buckets in the local compose Redis before the suite, the same way a test DB is reset.
 * CI starts from a fresh stack, so nothing to do there.
 */
export default function globalSetup() {
  if (process.env.CI) return;
  try {
    execFileSync(
      'docker',
      [
        'exec',
        'jasdev-redis-1',
        'sh',
        '-c',
        // Gateway, catalog and engine buckets.
        "for p in 'rl:gateway:*' 'catalog:rl:*' 'rl:engine:*'; do redis-cli --scan --pattern \"$p\" | xargs -r redis-cli DEL > /dev/null; done",
      ],
      { stdio: 'ignore', timeout: 10_000 },
    );
  } catch {
    console.warn('e2e: could not reset local rate-limit buckets (is the compose stack up?)');
  }
}
