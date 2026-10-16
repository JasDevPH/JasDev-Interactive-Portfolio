# ADR 0006: Layered abuse protection for public write endpoints

- **Status:** Accepted
- **Date:** 2026-10-16

## Context

The Lab and the contact form call real, deployed backends with no login. Three endpoints create
rows or send email for anonymous visitors:

- `POST /auth/register` (demo users)
- `POST /contact` (stored, plus a confirmation and a notification email)
- `POST /payments/checkout-session` (orders)

Before this phase they had per-IP rate limits (on top of the gateway-wide limit), a honeypot on
the contact form, and a 24-hour purge of demo users. The catalog and engine are also publicly
reachable, but had no limit at all, and two tables (`orders` and the engine's `visits`) grew
forever.

## Decision

Four layers, each cheap and each covering a different failure:

1. **Cloudflare Turnstile on the three write endpoints.**
   - The browser widget runs in `interaction-only` mode, so most visitors never see it.
   - Each request sends a single-use token in `X-Turnstile-Token`. The contact form's server
     action forwards it from the widget's hidden field.
   - The gateway's `requireHuman` middleware redeems the token with `siteverify`, sending the
     visitor IP and the request id as the idempotency key.
   - It **fails closed**: a missing or rejected token returns 403, and an unreachable `siteverify`
     returns 503.
   - It is off when `TURNSTILE_SECRET_KEY` is empty (local development and CI). Cloudflare's
     always-pass test keys exercise the full path end to end.
2. **Per-IP limits on every public service.**
   - The catalog and engine use the gateway's Redis sliding-window Lua script, with the same
     `RateLimit-*`/`Retry-After` headers and 429 body. The default is 120 requests/min.
   - Probes and preflights are exempt. On the catalog, so is the gateway when it holds the
     service key.
   - The limiter fails open, because these are read endpoints. The gateway's credential limits
     already fail closed.
   - The client IP honours `TRUST_PROXY` hops like Express. Without that, uvicorn and Go would see
     only Railway's edge proxy, and every visitor would share one bucket.
3. **Nightly cleanup.**
   - Once per UTC day (18:00, which is 02:00 in Manila), the gateway deletes test-mode orders and
     webhook event ids older than 30 days, and the engine deletes visits older than 90.
   - A date-keyed Redis `SET NX` lock makes each run happen exactly once across replicas and
     restarts. A failed run releases the lock, so the next 15-minute check retries.
4. **Existing layers stay:** the honeypot, the per-feature limits and the 24-hour demo-user purge.

## Alternatives considered

- **hCaptcha / reCAPTCHA.** Rejected: both use more tracking, and reCAPTCHA needs a consent
  banner in some regions. Turnstile is free and privacy-preserving.
- **Turnstile on every Lab call.** Rejected: read demos are already rate-limited, and a challenge
  on each click would break the "try it live" experience.
- **A cron service (Railway cron, GitHub Actions) for cleanup.** Rejected: it adds a deployable
  and needs database credentials outside the services. An in-process job with a Redis lock reuses
  each service's own least-privilege role.
- **A Cloudflare proxy (WAF) in front of everything.** This is the stronger long-term option. It
  was deferred because it means moving DNS from Vercel and re-testing TLS for all five
  subdomains.

## Consequences

- Production needs a Turnstile site key (web) and a secret (gateway). Until both are set, the
  check is off and only the rate limits and honeypot apply.
- The Turnstile script loads from `challenges.cloudflare.com` on the pages that use it, and only
  there.
- Lab order history and visit stats now cover a rolling window (30 and 90 days).
