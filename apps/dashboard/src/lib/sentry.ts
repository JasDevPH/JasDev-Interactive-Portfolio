/**
 * Error tracking (Sentry free tier). Off unless VITE_SENTRY_DSN is set. The SDK is a
 * separate chunk loaded after the first render; errors only, no tracing or replay, and
 * no cookies, bodies or user info (the dashboard handles admin data).
 */
export function startSentry(dsn = import.meta.env.VITE_SENTRY_DSN): boolean {
  if (!dsn) return false;
  void import('@sentry/react').then((Sentry) =>
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      tracesSampleRate: 0,
      dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
      initialScope: { tags: { service: 'dashboard' } },
    }),
  );
  return true;
}
