# ADR 0007: Observability on free tiers (logs, errors, uptime, analytics)

- **Status:** Accepted
- **Date:** 2026-10-16

## Context

Five deployables on three platforms (Vercel, Railway, managed data stores) and no budget. Before
this phase:

- The gateway logged JSON with pino and the engine with slog.
- The catalog printed "JSON" from a format string, which broke whenever a message contained a
  quote, and had no per-request access line.
- Errors were only visible by reading platform logs.
- Nothing watched production between deploys.

## Decision

- **Structured logs, one shape everywhere.** All three services log one JSON object per line with
  `time`, `level`, `service` and `msg`. Access lines add `requestId`, `method`, `path`, `status`
  and `durationMs`. The catalog got a real `JsonFormatter` and an access line, including for 500s,
  and uvicorn's text access log is off. Health probes are not logged. The request id is the same
  `X-Request-Id` returned to clients, so a user's report can be traced across services.
- **Sentry (free tier) in all five apps, errors only:**
  - Gateway: `@sentry/node`. The error handler reports 5xx responses with their request id.
  - Catalog: `sentry-sdk`. The 500 handler reports each error once, with its request id.
    Auto-instrumentation and log-to-event capture are off, so nothing is reported twice.
  - Engine: `sentry-go`. Panics and failed dependencies are reported through `httpx.Report`.
  - Web: `@sentry/nextjs`. On the server, `onRequestError` reports errors. The browser SDK is a
    separate chunk loaded when the browser is idle, so it costs nothing at first paint.
  - Dashboard: `@sentry/react`. Lazy-loaded in the same way, and the CSP allows the ingest hosts.
  - **Privacy rules everywhere:** no tracing or replay; no cookies, bodies, user info or frame
    locals; credential headers denied and scrubbed again in `beforeSend`. A test in each service
    fails if a secret header value appears in an event. The catalog test caught frame locals
    carrying raw ASGI headers, which is why `include_local_variables=False` is set.
  - Every app is a no-op without a DSN.
  - SDK versions are pinned to releases at least two weeks old.
- **Uptime.**
  - `.github/workflows/uptime.yml` runs `scripts/smoke-prod.sh` every hour: health and readiness
    of every service, `/bench/primes` agreement, the catalog, both frontends and CORS.
  - It retries once after a minute, then opens or updates an issue. The next passing run closes
    the issue.
- **Analytics.** Vercel Web Analytics: cookieless and first-party (`/_vercel/insights`), so no
  consent banner is needed. Query strings are removed before sending, so search terms and filters
  are never recorded.

## Alternatives considered

- **OpenTelemetry tracing to a hosted backend.** Rejected for now: free tiers are small, and
  request ids already link the logs.
- **An external uptime service (UptimeRobot, Better Stack).** Faster alerts, but another account.
  The Actions monitor runs the full smoke test rather than a single ping.
- **A 15-minute uptime schedule.** Rejected: in a private repo that is about 2,900 billed minutes
  a month, over the free Actions quota. Hourly is about 720.
- **Plausible / Umami.** Good, but another account or host. Vercel's analytics is built in.

## Consequences

- Sentry DSNs come from `SENTRY_DSN_BACKEND`, `SENTRY_DSN_WEB` and `SENTRY_DSN_DASHBOARD` in
  `scripts/prod.sh`.
- Without source-map upload (it needs a Sentry auth token in the build), browser stack traces
  point at minified code. That can be added later with `withSentryConfig`.
- Uptime alerts arrive as GitHub issue notifications. GitHub runs scheduled workflows on a
  best-effort basis, so a run can start a few minutes late.
