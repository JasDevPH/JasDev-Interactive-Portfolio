import * as Sentry from '@sentry/node';

const SECRET_HEADERS = [
  'authorization',
  'cookie',
  'set-cookie',
  'x-service-key',
  'x-web-key',
  'stripe-signature',
  'x-turnstile-token',
];

/**
 * Error tracking (Sentry free tier). Off unless SENTRY_DSN is set. Errors only: no tracing,
 * no default PII, and request headers/cookies are stripped before an event leaves the process.
 */
export function initSentry({
  dsn,
  environment,
  release,
  transport,
}: {
  dsn: string | undefined;
  environment: string;
  release: string | undefined;
  /** Tests inject an in-memory transport. */
  transport?: Sentry.NodeOptions['transport'];
}): boolean {
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment,
    ...(release ? { release } : {}),
    // No cookies, bodies or user info; credential headers never collected.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      httpHeaders: { request: { deny: SECRET_HEADERS }, response: false },
    },
    tracesSampleRate: 0,
    initialScope: { tags: { service: 'gateway' } },
    beforeSend: scrubEvent,
    ...(transport ? { transport } : {}),
  });
  return true;
}

/** Second layer: drops credentials from an event even if an integration attached them. */
export function scrubEvent<E extends Sentry.ErrorEvent>(event: E): E {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    if (event.request.headers) {
      for (const name of Object.keys(event.request.headers)) {
        if (SECRET_HEADERS.includes(name.toLowerCase())) {
          event.request.headers[name] = '[REDACTED]';
        }
      }
    }
  }
  return event;
}

/** Report an unexpected (5xx) error with its request id; a no-op when Sentry is off. */
export function captureError(err: unknown, requestId: string): void {
  Sentry.withScope((scope) => {
    scope.setTag('requestId', requestId);
    Sentry.captureException(err);
  });
}

/** Flush queued events before the process exits. */
export async function flushSentry(timeoutMs = 2_000): Promise<void> {
  await Sentry.flush(timeoutMs).catch(() => false);
}
