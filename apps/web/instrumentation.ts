import type { Instrumentation } from 'next';

/**
 * Server error tracking (Sentry free tier). Off unless SENTRY_DSN is set: errors only, no
 * tracing, and no cookies, bodies or user info. Loaded lazily so a site without a DSN never
 * pays for the SDK.
 */
const dsn = process.env.SENTRY_DSN;
const enabled = Boolean(dsn) && process.env.NEXT_RUNTIME === 'nodejs';

export async function register() {
  if (!enabled) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? 'development',
    ...(process.env.VERCEL_GIT_COMMIT_SHA ? { release: process.env.VERCEL_GIT_COMMIT_SHA } : {}),
    tracesSampleRate: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      httpHeaders: { request: { deny: ['authorization', 'cookie', 'x-web-key'] }, response: false },
    },
    initialScope: { tags: { service: 'web' } },
  });
}

/** Errors thrown while rendering pages, route handlers and server actions. */
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!enabled) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
};
