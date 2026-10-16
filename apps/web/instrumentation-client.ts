/**
 * Browser error tracking (Sentry free tier). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
 * The SDK is a separate chunk fetched when the browser is idle, so it never competes with
 * the first paint; errors only, no tracing or session replay.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn && typeof window !== 'undefined') {
  const start = () =>
    import('@sentry/nextjs').then((Sentry) =>
      Sentry.init({
        dsn,
        environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'development',
        tracesSampleRate: 0,
        dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
        initialScope: { tags: { service: 'web' } },
      }),
    );
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => void start());
  else setTimeout(() => void start(), 2_000);
}
