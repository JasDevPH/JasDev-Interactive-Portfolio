/**
 * Browser error tracking (Sentry free tier). Off unless NEXT_PUBLIC_SENTRY_DSN is set.
 *
 * The SDK is a large chunk, so it loads on the visitor's first interaction (scroll, tap, key,
 * pointer) or on the first error, never during the initial load. Errors raised before it loads
 * are buffered and reported once it is ready. Errors only: no tracing or session replay.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
const TRIGGERS = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;

if (dsn && typeof window !== 'undefined') {
  const early: unknown[] = [];
  const onError = (e: ErrorEvent) => {
    early.push(e.error ?? new Error(e.message));
    start();
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    early.push(e.reason);
    start();
  };
  let started = false;

  function start() {
    if (started) return;
    started = true;
    for (const t of TRIGGERS) window.removeEventListener(t, start);
    void import('@sentry/nextjs').then((Sentry) => {
      Sentry.init({
        dsn,
        environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? 'development',
        tracesSampleRate: 0,
        dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
        initialScope: { tags: { service: 'web' } },
      });
      // Sentry's own handlers take over from here.
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      for (const err of early.splice(0)) Sentry.captureException(err);
    });
  }

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  for (const t of TRIGGERS) window.addEventListener(t, start, { passive: true, once: true });
}
