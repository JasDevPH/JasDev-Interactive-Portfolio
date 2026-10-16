# Progress Log

Checkpoint log maintained by Claude Code. Newest checkpoint at the bottom.
Format follows section 3 of `docs/BUILD_PLAN.md`.

| Phase | Name                                      | Status                                                          | Branch               |
| ----- | ----------------------------------------- | --------------------------------------------------------------- | -------------------- |
| 0     | Repo scaffold & conventions               | ✅ Approved, merged into `master`                               | `phase-0-scaffold`   |
| 1     | Local infrastructure (Docker)             | ✅ Approved, merged into `master`                               | `phase-1-infra`      |
| 2     | Shared contracts                          | ✅ Approved, merged into `master`                               | `phase-2-contracts`  |
| 3     | Express gateway: foundation & security    | ✅ Approved, merged into `master`                               | `phase-3-gateway`    |
| 4     | Auth & security showcase (gateway)        | ✅ Approved, merged into `master`                               | `phase-4-auth`       |
| 5     | Stripe payments showcase (gateway)        | ✅ Approved, merged into `master`                               | `phase-5-payments`   |
| 6     | FastAPI catalog service (MongoDB + Redis) | ✅ Approved, merged into `master` (seed text still placeholder) | `phase-6-catalog`    |
| 7     | Go engine service (Postgres + Redis)      | ✅ Approved, merged into `master`                               | `phase-7-engine`     |
| 8     | Next.js portfolio site (core pages)       | ✅ Approved, merged into `master`                               | `phase-8-web`        |
| 9     | The Lab (interactive skill demos)         | ✅ Approved, merged into `master`                               | `phase-9-lab`        |
| 10    | Vite + React + TanStack dashboard         | ✅ Approved, merged into `master`                               | `phase-10-dashboard` |
| 11    | Full Docker stack & CI                    | ✅ Approved, merged into `master`                               | `phase-11-ci`        |
| 12    | Production deployment                     | ✅ Checkpoint posted, awaiting approval                         | `phase-12-deploy`    |

---

## ✅ CHECKPOINT 0 — Repo scaffold & conventions

Branch: phase-0-scaffold Commit: d5b835e (merged into master as 23d8bfe)

### Built

- pnpm workspace: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `pnpm-lock.yaml`
- Conventions: `.gitignore`, `.gitattributes`, `.editorconfig`, `.nvmrc` (24)
- Lint/format/TS: `eslint.config.mjs`, `prettier.config.mjs`, `.prettierignore`, `tsconfig.base.json`, `tsconfig.json`
- `Makefile` (up, down, logs, test, lint, typecheck, fmt, help)
- `.env.example` (all vars stubbed with placeholders)
- Docs: `docs/PROGRESS.md`, `docs/adr/0001-monorepo.md`

### Tests run

- `pnpm install --frozen-lockfile` → OK
- `pnpm lint` → exit 0 (2 files, 0 errors)
- `pnpm typecheck` → exit 0 (2 files checked)
- `pnpm fmt:check` → exit 0
- `make lint typecheck test up` → exit 0

### Issues / decisions / deviations

- Default branch is `master` (the plan says `main`). Kept `master` at the user's request.
- Node upgraded from 20.16 to 24.20.0 LTS via winget, and GNU Make installed via winget (ezwinports.make).
- TypeScript is pinned to 6.0.3, not the latest 7.0.2, because typescript-eslint 8.71.1 needs `typescript <6.1.0`.
- Added `.gitattributes` (LF line endings) so Windows checkouts match `.editorconfig`/Prettier.

---

## ✅ CHECKPOINT 1 — Local infrastructure (Docker)

Branch: phase-1-infra Commit: db17c87 (merged into master as 0cc2a0f)

### Built

- `infra/docker-compose.yml`: postgres:16.15-alpine, mongo:7.0.43, redis:7.4.11-alpine (requirepass, AOF everysec). Healthchecks, named volumes, ports on 127.0.0.1, `no-new-privileges`, required env interpolation.
- `infra/postgres/init/001_roles.sql`: least-privilege `APP_DB_USER` role. Credentials come from env via psql `\getenv`.
- `scripts/check-infra.sh`: waits until healthy, pings all three datastores, checks Redis auth, and checks the app role's privileges.
- `Makefile`: new `env`, `ps`, `check-infra` targets. `up` now runs `docker compose up -d --wait`, and `test` now also runs the infra checks.

### Tests run

- `make up` → exit 0. `docker compose ps` shows postgres, mongo and redis **(healthy)** on 127.0.0.1.
- `scripts/check-infra.sh` → 10/10 PASS, exit 0. Includes pg_isready, mongo ok=1, redis PONG and NOAUTH, app role connects, and `CREATE DATABASE` is denied.
- Negative test: Redis stopped → check-infra exits 1. Redis restarted → exits 0.
- `make test`, `make lint typecheck`, `pnpm fmt:check` → exit 0.
- Each container's PID 1 runs non-root: postgres uid 70, mongodb uid 999, redis uid 999.

### Issues / decisions / deviations

- The app role gets `USAGE, CREATE` on schema `public` so Drizzle migrations can run in Phase 3. A separate migrator role could be split out later.
- `make up` creates `.env` from `.env.example` when it's missing. `.env` is git-ignored.
- Fixed during testing: Redis ran as root because an `sh -c` wrapper bypassed the entrypoint's privilege drop. It now runs `redis-server` directly.
- Fixed during testing: on Windows, make calls the script as `bash scripts/check-infra.sh`. The shebang path broke on the spaces in the repo path.
- The init SQL runs only on first boot of the `pg_data` volume. If you change the app role credentials, run `docker compose ... down -v` first.

---

## ✅ CHECKPOINT 2 — Shared contracts

Branch: phase-2-contracts Commit: e0d0f34 (plus a4c4c68 docs; merged into master as 529162c)

### Built

- `packages/contracts` (`@jasdev/contracts`), with zod 4.6.5, vitest 5.0.3 and @redocly/cli 2.62.1, all exact-pinned.
- OpenAPI 3.1: `openapi/common.yaml` holds the shared components:
  - Error shape, ErrorCode, ServiceName, Health and Ready, BenchResult, the `n` parameter.
  - Standard headers: X-Request-Id, X-Response-Time, X-Service, X-Cache, RateLimit-\*, Retry-After.
  - Shared responses: 400, 401, 403, 404, 409, 429, 500, 503.
- Per-service specs:
  - `gateway.yaml` (13 ops: auth, payments, webhooks, lab, ops, bench).
  - `catalog.yaml` (8 ops, service-key security on writes).
  - `engine.yaml` (6 ops).
- zod schemas and inferred types in `src/`:
  - ApiError and ERROR_STATUS.
  - HEADERS, ServiceName, CacheStatus.
  - HealthStatus and ReadyStatus.
  - BenchPrimesQuery and BenchResult.
  - Project, ProjectInput, ProjectPatch, ProjectList, ProjectListQuery, StackCount.
  - Order, PublicOrder, CheckoutSessionRequest and Response, IdempotencyKey.
- `fixtures/primes.json`: π(n) reference values shared by all three services' tests.
- `test/openapi-sync.test.ts`: bundles the specs and checks that their enums and fields match zod.

### Tests run

- `pnpm --filter contracts lint:openapi` → gateway, catalog and engine valid, 0 warnings.
- `pnpm --filter contracts test` → 6 files, 98/98 passed.
- Negative checks:
  - A dangling `$ref` → Redocly reports 3 errors and exits 1.
  - Adding a zod-only category → the sync test fails.
- `pnpm lint` (16 files, 0 problems, plus OpenAPI), `pnpm typecheck`, `pnpm fmt:check`, `make test` → exit 0.

### Issues / decisions / deviations

- No build step. `exports` points at `src/index.ts`, and the code uses only erasable TS syntax with `.ts` imports, so Node 24 can run it natively and bundlers can consume it directly.
- Added Health/Ready schemas, which weren't in the phase list, so every service's probes share one shape. `/ready` returns 503 with a `ReadyStatus` body (per-dependency checks) instead of `ApiError`.
- The root ESLint config now allows `_`-prefixed unused variables.
- Deferred to their phases:
  - Contact form endpoint (Phase 8).
  - Admin proxy routes gateway → catalog (Phase 10).
  - zod schemas for auth (Phase 4).

---

## ✅ CHECKPOINT 3 — Express gateway: foundation & security

Branch: phase-3-gateway Commit: 14f5f45 (merged into master as e86f2ce)

### Built

- `services/gateway` (`@jasdev/gateway`): Express 5.3, run directly by Node 24 (TypeScript type stripping, no build step).
- `src/config/env.ts`: zod-validated env. Fails fast and lists the bad keys without printing their values.
- Middleware:
  - `requestContext`: X-Request-Id, X-Service, X-Response-Time.
  - helmet.
  - `cors`: allowlist; a disallowed origin gets a 403 in the standard error shape.
  - JSON limit (413 when exceeded, 400 for malformed JSON).
  - pino-http with redaction.
  - `rateLimit`: Redis sliding window (sorted set, atomic Lua, Redis server clock). Sets RateLimit-\*, returns 429 with Retry-After, fails open if Redis is down.
  - `notFound` and `errorHandler`.
- Routes:
  - `/health`.
  - `/ready` (Postgres and Redis, 1s timeout each, 503 with per-check results).
  - `/bench/primes` (validated with the contracts' `BenchPrimesQuery`).
- Database:
  - Drizzle (`src/db/`) and a `pg` pool with a statement timeout.
  - `drizzle.config.ts` and `drizzle/0000_baseline.sql`.
  - `src/db/migrate.ts` runs as the migrator role.
- `src/server.ts`: graceful shutdown on SIGTERM/SIGINT. Closes the server, then the pool, then Redis, and forces exit after 10s.
- `Dockerfile`: multi-stage, `node:24.21-alpine`, production dependencies only, root-owned code, `USER node`, HEALTHCHECK.
- Compose services, under profiles `gateway` and `full`:
  - `gateway-migrate`: one-shot job.
  - `gateway`: read-only filesystem, `cap_drop: ALL`, 127.0.0.1:4000.
- **Postgres role split:** `001_roles.sql` now creates `jasdev_migrator` (owns `public`, runs DDL) and makes `jasdev_app` DML-only through default privileges. `check-infra.sh` now runs 13 checks.
- Makefile: new `gateway` and `migrate` targets. `down` and `ps` now cover every profile. Also added `.dockerignore`, plus `MIGRATOR_*`, `JSON_BODY_LIMIT` and `TRUST_PROXY` in `.env.example`.

### Tests run

- `pnpm --filter gateway test` → 6 files, 55/55 passed (real compose Postgres and Redis):
  - health and ready, including 503 with Redis stopped and with Postgres unreachable.
  - The 21st request gets 429 with headers.
  - Rejected requests aren't recorded.
  - Probes are exempt from the limit, and the limiter fails open.
  - bench results match the fixtures, and 8 kinds of invalid input get 400.
  - helmet headers, CORS allow/preflight/deny, request-id echo and sanitizing.
  - 404, 400 and 413 in the standard shape.
  - config fail-fast without leaking values.
  - role separation: DML yes, DDL no, migrations only as the migrator.
- Mutation check: an off-by-one in the Lua script makes 2 rate-limit tests fail.
- `docker compose up gateway` → migrate exited with 0, gateway **healthy**. In the container:
  - Runs as uid 1000 on a read-only filesystem.
  - A real Redis stop gives 503, and a restart gives 200.
  - `docker stop` produces a clean SIGTERM shutdown with exit 0.
  - Logs show `authorization` and `cookie` as `[REDACTED]`.
- `make test` (98 + 55 tests, 13 infra checks), `pnpm lint` (42 files, 0 problems, plus OpenAPI), `pnpm typecheck`, `pnpm fmt:check` → exit 0.

### Issues / decisions / deviations

- Drizzle's migrator needs `CREATE` on the database, so the user chose a separate migrator role over widening the app role. This changed Phase 1's `001_roles.sql`, and local Postgres had to be recreated once with `down -v`.
- The rate limiter fails open: if Redis is unreachable, traffic is allowed and a warning is logged. The Phase 4 login limiter may need to fail closed instead.
- Compose builds the database URLs from `${APP_DB_PASSWORD}` and friends, so passwords containing URL-special characters must be percent-encoded.
- Approved dependencies not named in the phase: ioredis, cors, pino, drizzle-kit, and the `@types/*` packages.

---

## ✅ CHECKPOINT 4 — Auth & security showcase (gateway)

Branch: phase-4-auth Commit: 48b7c00 (merged into master as 8d885c6)

### Built

- Migration `0001_auth`: `users` (unique email, `user_role` enum) and `refresh_tokens` (hash only, family, parent, replaced_by, revoked_at and reason; tokens are deleted along with their user). The journal moved to the `drizzle` schema, which the app role can't access.
- `lib/password.ts`: argon2id with m=19 MiB, t=2, p=1, plus a dummy verify for unknown emails.
- `lib/tokens.ts`: HS256 access JWT (15 min) with strict claim validation, and 256-bit refresh tokens stored as SHA-256 hashes.
- `lib/cookies.ts`: refresh cookie `HttpOnly; Secure; SameSite=Strict; Path=/auth`.
- `auth/service.ts`:
  - register and login.
  - Rotation inside a transaction with `SELECT … FOR UPDATE`; reusing a revoked token revokes the family.
  - logout and the active-family check.
- `middleware/requireAuth.ts`: Bearer JWT plus a check that the token's family is still active, so revocation takes effect immediately.
- Rate limiter gained a custom key and a fail-closed mode:
  - Login: 5 per 15 min per IP + email.
  - Register: 10 per hour per IP.
  - Both return 503 while Redis is down.
- Routes:
  - `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`.
  - `GET /lab/security/inspect`.
- `auth/purge.ts`: purges demo users older than 24 h every 15 min, guarded by a Redis lock.
- Contracts: zod `Credentials`, `AuthTokens`, `User`, `SecurityInspection`, plus OpenAPI sync tests.
- `docs/adr/0002-auth.md` with a mermaid sequence diagram of token rotation and reuse detection.

### Tests run

- `pnpm --filter gateway test` → 8 files, 89/89 passed:
  - Happy path: register → login → me → refresh → logout.
  - Reuse: 401, family revoked, sibling sessions unaffected, concurrent replay detected.
  - Identical responses for wrong password vs unknown email.
  - Expired token, foreign key, `alg=none` and wrong audience all get 401.
  - The 6th login attempt gets 429; with Redis down, login gets 503.
  - Purge removes only old demo users; its first round waits for Redis; only one instance runs it.
- `pnpm --filter contracts test` → 7 files, 111/111.
- Mutation checks:
  - Removing the family revocation fails 2 tests.
  - Removing the active-family check fails 3 tests.
  - Reverting the purge fix fails its regression test.
- Container end to end:
  - argon2 works on Alpine and the startup purge completes.
  - A stolen-cookie replay gets 401 and revokes the real session.
  - Brute force gets 429.
- `make test`, `pnpm lint` (55 files, 0 problems), `pnpm typecheck`, `pnpm fmt:check` → exit 0.

### Issues / decisions / deviations

- **Bug found and fixed:** the purge's first run fired before Redis connected, and failed because the client has no offline queue. It now waits for `ready`, and a regression test covers it.
- The gateway container refused to boot with the `change-me` JWT secret, as designed. A random 64-character secret was generated into the local `.env`, which is git-ignored.
- A duplicate registration returns a generic 409. The status code still reveals that the email exists. That's a documented trade-off in ADR 0002.
- Concurrent refreshes with the same token count as reuse, so clients must serialize refresh calls.

---

## 🟡 CHECKPOINT 5 — Stripe payments showcase (gateway)

Branch: phase-5-payments Commits: 1461e6c, 09e3aa2, fe9169b (merged into master as deb652d)

**Status:** automated tests pass, and the Webhook Relay test passed (2026-10-10) on the user's machine with their Relay account (bucket `stripe-portfolio`, `relay forward` agent, simulated mode):

- Pay (`evt_sim_97a0b9791ed60c48`): delivered to Webhook Relay with 200. Relay logged `webhook forwarded … status: 200 OK`. The gateway logged `signature verified` and the order became `paid`, appearing in `/payments/orders/recent`.
- Resend of the same event id: Relay forwarded it again with 200, and the gateway logged `duplicate stripe event ignored`. The timeline still holds 1 event.

**Update (simulated mode, ADR 0003):** the user has no Stripe account (signup unavailable) but has Webhook Relay. They chose "Stripe + simulated mode":

- `PAYMENTS_MODE=simulated` is the default. The gateway serves a labelled test checkout page at `/payments/simulated-checkout/:id`.
  - Pay or Decline build Stripe-format events, sign them with Stripe's algorithm using a self-generated `whsec_`, and POST them to `SIMULATED_WEBHOOK_URL` (Webhook Relay) or back over loopback.
  - Resend replays the same event id.
- `PAYMENTS_MODE=stripe` keeps the real integration.
- New `GET /payments/tiers` returns the mode and prices, added to contracts with zod and OpenAPI.
- Tests: `simulated.test.ts` adds 9 tests:
  - Pay, decline and resend-as-duplicate.
  - Delivery to a stand-in Relay server, with the signature verified by Stripe's `constructEvent`.
  - Idempotency replay and conflict, 404 and 400 cases.
  - The routes aren't mounted in stripe mode.
- Config tests: a key is optional in simulated mode and required in stripe mode; live keys are refused in both.
- Mutation: signing with the wrong secret fails 4 tests.
- Container: pay → 200 → paid; resend → duplicate, ignored; logs show `signature verified` ×2 and `duplicate stripe event ignored` ×1.
- Totals: `make test` 113 + 130 tests and the infra checks; lint 62 files, 0 problems.

### Built

- Config:
  - `STRIPE_SECRET_KEY` must be a test key; `sk_live_`/`rk_live_` **refuse to boot**.
  - `STRIPE_WEBHOOK_SECRET` must start with `whsec_`.
  - Success and cancel URLs, plus the checkout rate limit (10 per 10 min per IP).
- Migration `0002_payments`:
  - `orders`: tier, amount, currency, `order_status`, unique `stripe_session_id`, payment intent id.
  - `stripe_events`: event id as primary key, type, session id. No raw payload or PII is stored.
- `payments/tiers.ts`: server-side prices (coffee $5, lunch $15, sponsor $50).
- `payments/provider.ts`: a `PaymentsProvider` interface over the Stripe SDK, injected into `createApp`.
- `payments/service.ts`:
  - The order id comes from the `Idempotency-Key`, so retries replay the same Stripe session.
  - Webhook processing is one transaction that starts with `INSERT … ON CONFLICT DO NOTHING`.
  - `completed` marks the order paid; `payment_failed` marks it failed but never downgrades a paid order.
  - The feed and timeline queries.
- Routes:
  - `POST /payments/checkout-session`: strict `{ tier }` body, `Idempotency-Key` required.
  - `POST /webhooks/stripe`: `express.raw`, mounted before the JSON parser and the general limiter; signature verified, then logs `signature verified`.
  - `GET /payments/orders/recent`.
  - `GET /lab/payments/timeline/:sessionId`.
- Contracts: `PaymentTimeline` gained `status` (zod and OpenAPI, sync-tested).
- Compose: Stripe env on the gateway, and a `webhookrelay` service (profile `stripe`) pinned by digest, running as uid 65534 on a read-only filesystem with all capabilities dropped.
- `docs/STRIPE_LOCAL_WEBHOOKS.md`. New env entries: `CHECKOUT_RATE_LIMIT_*`, `RELAY_KEY`, `RELAY_SECRET`, `RELAY_BUCKET`.

### Tests run

- `pnpm --filter gateway test` → 9 files, 119/119; `payments.test.ts` has 30 tests:
  - Checkout with Stripe mocked: server price; client `amount`, `amountCents`, `price` or an unknown tier get 400 and Stripe is never called.
  - `Idempotency-Key` is required and passed through; a retry returns the same session and order.
  - A Stripe idempotency conflict gets 409, a provider failure gets 503, and no secrets leak.
  - Webhooks (signed with `generateTestHeaderString`):
    - Valid signature → 200 and the order is paid.
    - Wrong secret, tampered body or missing signature → 400 and nothing is recorded.
    - Same event twice, or three times concurrently → processed once.
    - `payment_failed` → failed; a late `payment_failed` doesn't downgrade a paid order.
    - Foreign sessions are recorded only when they carry one of our tiers.
  - The feed is anonymized and paid/failed only; the timeline is ordered and includes status.
  - Live keys refuse to boot; the 11th checkout gets 429.
- Mutation checks:
  - Removing the duplicate short-circuit fails 2 tests.
  - Parsing the webhook body as JSON fails 9.
  - Allowing a paid order to be downgraded fails 1.
- Container end to end, with a simulated relayed delivery:
  - Placeholder key gives checkout 503; a client amount gets 400.
  - Signed delivery → 200, the resend → duplicate, a forged signature → 400.
  - The feed and timeline show the paid order.
  - The logs show `signature verified` and `duplicate stripe event ignored`, with no secrets.
- `make test` (112 + 119 tests and the infra checks), `pnpm lint` (60 files, 0 problems), `pnpm typecheck`, `pnpm fmt:check` → exit 0.

### Issues / decisions / deviations

- A real Checkout session needs a real `sk_test_` key (stripe mode). Simulated mode is the default and needs no Stripe account (ADR 0003).
- The Relay variables use `${VAR:-}` instead of `:?`, because compose interpolates every service, including inactive profiles. A required variable would have broken `make up`.
- Webhook Relay publishes only `:latest`, so the image is pinned by digest. A full agent connection is unverified without the user's Relay credentials; it starts as uid 65534 and stops on the missing key.

---

## ✅ CHECKPOINT 6 — FastAPI catalog service (MongoDB + Redis)

Branch: phase-6-catalog Commit: 19055c3 (merged into master as f4809d5)

### Built

- `services/catalog`: Python 3.12.15 (uv 0.13.0), FastAPI 0.143, Pydantic v2 settings, **PyMongo 4.18 async** (instead of the deprecated Motor, see ADR 0004), `redis.asyncio`, uvicorn. Dependencies pinned in `uv.lock`.
- Endpoints:
  - `/health`, `/ready` (Mongo + Redis).
  - `/bench/primes`, matching the contract and the gateway.
  - `GET /projects`: stack and category filters, `$text` search, cursor pagination over (year desc, `_id` desc).
  - `GET /projects/{slug}`, `GET /stacks`.
  - `POST /projects` and `PATCH /projects/{slug}`, protected by `X-Service-Key` (constant-time compare).
- Standard error shape: validation errors return 400 (not FastAPI's default 422); unknown routes and methods return 404; oversized bodies 413; malformed JSON 400.
- Standard headers: `X-Request-Id`, `X-Response-Time`, `X-Service: catalog`, `X-Cache`. Strict query parsing rejects unknown or repeated parameters.
- Redis cache-aside (TTL 60 s) on list, detail and stacks, with generation-key invalidation on admin writes. Fails open if Redis is down.
- Mongo indexes: unique `slug`, a weighted text index, `stack`, and the year/`_id` sort key.
- **Mongo least privilege:** `infra/mongo/init/001_catalog_user.js` creates `catalog_app` with readWrite on `catalog` (and `catalog_test`). `check-infra.sh` now runs 16 checks, including "sees no system databases" and "cannot read admin".
- `scripts/seed.py` plus `seed/projects.json`: 10 projects marked **PLACEHOLDER** for review, upserted by slug (idempotent).
- Dockerfile: `python:3.12.15-slim`, uv build stage, non-root uid 10001, read-only venv, 2 uvicorn workers, healthcheck. Compose service `catalog` under profiles `catalog` and `full`.
- Makefile: `catalog`, `seed`, `test-catalog`, `lint-catalog`, `typecheck-catalog`, all wired into `test`, `lint`, `typecheck` and `fmt`.

### Tests run

- `pytest`: 88 passed, against the real Mongo and Redis in an isolated `catalog_test` database:
  - filters, search, pagination (no duplicates, consistent order, with a filter), 9 invalid queries → 400.
  - detail and 404, stack counts.
  - cache: MISS then HIT; distinct keys per query; TTL; create and patch invalidate; Redis down → 200 MISS and `/ready` 503.
  - admin: 401 for missing, wrong or empty key (checked before the body), 409 duplicate, 8 validation cases (strict types), patch rules, 404.
  - bench: matches the fixtures, rejects the same 10 invalid inputs as the gateway.
  - headers, request-id sanitising, 404 for unknown routes/methods, 400 and 413 bodies, `/docs` off in production, config fail-fast.
- `ruff check` and `ruff format --check` clean; `mypy --strict` clean (23 files).
- Mutation checks:
  - Disabling invalidation fails 2 tests.
  - Skipping the key check fails 4.
  - A cursor off-by-one fails 2.
- Container: healthy; uid 10001 on a read-only filesystem; 2 workers; `/docs` returns 404; clean SIGTERM shutdown with exit 0; image 214 MB; every smoke check passes.
- `make lint typecheck test` (catalog 88 + contracts 113 + gateway 130, plus 16 infra checks) and `pnpm fmt:check` → exit 0.

### Issues / decisions / deviations

- Motor was replaced by PyMongo's async API (user approved; ADR 0004).
- Bug found and fixed: write responses carried microsecond timestamps while MongoDB stores milliseconds. Timestamps are now truncated with `utcnow()`.
- The local Mongo volume was reset once (it was empty) so the init script could create `catalog_app`.
- Test isolation fix: the gateway tests no longer use `SIMULATED_WEBHOOK_URL` from `.env`, so they can't deliver to the real Relay.
- The shared `.env` uses `LOG_LEVEL=info`; the catalog accepts either case.

---

## ✅ CHECKPOINT 7 — Go engine service (Postgres + Redis)

Branch: phase-7-engine Commit: 816a289 (merged into master as e687b2d)

### Built

- `services/engine` (Go 1.27, stdlib `net/http` routing): pgx/v5 pool, go-redis/v9, `log/slog` JSON logs, golang-migrate v4; staticcheck as a `go tool` dependency.
- One binary, three subcommands: `serve` (default), `migrate` (migrator role), `healthcheck` (the distroless image has no shell or curl).
- `internal/httpx`, shared by every handler:
  - Request id and panic recovery (500 without leaking the panic value).
  - A 10 s per-request context timeout and JSON access logs (no headers).
  - The standard error shape and headers; unknown routes and methods return a JSON 404.
- Endpoints:
  - `/health`, `/ready` (Postgres and Redis in parallel, 1 s each).
  - `/bench/primes`: contract-identical, strict query parsing.
  - `/bench/concurrency?workers=1..64&jobs=1..10000`: goroutine worker pool, cancellable, returns throughput.
  - `POST /stats/visit`: body limited to 16 KB, unknown fields rejected, path validated; returns 202.
  - `GET /stats/visits`: total, last 24 h, zero-filled 30-day series and top 10 paths in one read-only snapshot; Redis cache (TTL 30 s, `X-Cache`) invalidated by new visits; fails open.
- Migration `0001_visits` (DB-level length check, indexes). History is in `engine_meta.schema_migrations`, hidden from the app role. The runtime uses the DML-only app role.
- Dockerfile: `golang:1.27.2-alpine` build → **distroless `static-debian12:nonroot`** (pinned by digest), static stripped binary, 23.9 MB.
- Compose services, under profiles `engine` and `full`:
  - `engine-migrate`: one-shot job.
  - `engine`: read-only filesystem, all capabilities dropped, 127.0.0.1:8080.
  - `engine-test`: profile `test`; Linux toolchain for `-race`.
- `scripts/polyglot-check.sh`: compares `/bench/primes` across all three services and the fixture.
- Makefile targets: `engine`, `stack`, `polyglot`, `test-engine`, `lint-engine`, `typecheck-engine`, wired into `test`, `lint`, `typecheck` and `fmt`.

### Tests run

- `go test -race -count=1 ./...` in `golang:1.27.2-bookworm` on the compose network: bench, config, primes, server and stats all pass. The integration tests ran under `-race`, not skipped.
  - Unit (table-driven): sieve against the shared fixture; worker pool including cancellation; config fail-fast without leaking values.
  - Handlers: headers, request-id sanitising, ready (all ok, Redis down, Postgres down, Postgres hangs), primes contract plus 11 invalid inputs, concurrency bounds and timeout → 503, 10 visit validation cases, store failures → 503 without leaks, 404 for unknown route/method, panic recovery.
  - Integration (real Postgres and Redis):
    - Migrations are idempotent; history is in `engine_meta`; the app role can't read history or drop, alter or create tables; the DB enforces the path check.
    - Aggregation deltas (total, 24 h, 30-day series, top paths); the cache hits with a TTL; a new visit invalidates it.
    - Redis down → still served.
- `go vet` and `staticcheck` clean; `gofmt` clean.
- Mutation checks:
  - A sieve bug fails 3 tests.
  - Accepting repeated params fails 1.
  - No cache invalidation fails 1.
  - Ignoring cancellation fails 2.
- `scripts/polyglot-check.sh`: **all 9 cases agree** (gateway, catalog and engine all match the fixture). A dead engine URL makes it exit 1.
- Container: healthy; distroless, no shell; `nonroot`; read-only filesystem; capabilities dropped; graceful SIGTERM with exit 0; the worker pool scales from 4,123 to 32,121 jobs/s going from 1 to 8 workers.

### Issues / decisions / deviations

- The Windows host has no gcc and the race detector needs cgo, so `make test-engine` runs `go test -race` in a Linux Go container on the compose network. The same approach will work in CI.
- Pool test: single-job runs can measure 0 s on the coarse Windows clock, so throughput is reported as 0 rather than invented. Only measurable runs assert a positive throughput.
- Bug found while building, not shipped: `make services` silently did nothing because make treated the `services/` directory as an up-to-date target. The target is called `stack` instead.

---

## ✅ CHECKPOINT 8 — Next.js portfolio site (core pages)

Branch: phase-8-web Commit: da89b76 (merged into master as 3892cd7)

### Built

- **Case-study fields** (user choice): optional `problem`, `solution` and `architecture` (up to 6 layers, each a name plus tech) added across the contracts (zod and OpenAPI, sync-tested), the catalog's Pydantic models (omitted, never null), tests, and **placeholder** seed content for the 4 featured projects.
- **Gateway `POST /contact`:**
  - Honeypot `website` field: answers 202 but stores nothing.
  - Per-IP rate limit of 5 per hour, failing closed.
  - The visitor IP is trusted from `X-Client-Ip` only together with a valid `X-Web-Key` (constant-time); everyone else is limited by their socket IP.
  - Migration `0003_contact`; the IP is stored only as an HMAC; messages are purged after 90 days.
- **`apps/web`:** Next.js 16.4 App Router, React 19.3, Tailwind 4, shadcn/ui-style components (`components.json`), `motion` (Framer Motion), `next-themes`, lucide.
  - **Design:** neutral palette with an **indigo** accent, light and dark themes, Geist fonts, `MotionConfig reducedMotion="user"`, skip link, sticky header with a mobile menu.
  - **Pages:**
    - `/`: hero, a 7-tile bento skills grid (each tile links to `/lab#…`), featured projects, call to action.
    - `/projects`: stack and category chips plus search, kept in the URL, with animated layout transitions; data from the catalog.
    - `/projects/[slug]`: problem, solution, layered architecture diagram, highlights, stack and results; statically generated and refreshed every 60 s.
    - `/about`: placeholder bio and achievements, placeholder `resume.pdf`.
    - `/contact`: Server Action, zod validation, honeypot, forwarded to the gateway.
    - `/lab`: placeholder until Phase 9.
    - A 404 page.
  - Typed server-only catalog client: every response is parsed with the shared zod schemas. If the catalog is down, pages show an empty state and `next build` still works.
  - **SEO:** metadata API with a title template, Open Graph and Twitter cards, a `next/og` image, `sitemap.ts` (all projects) and `robots.ts`. Security headers set in `next.config.ts`.
- ESLint: `eslint-config-next` (core-web-vitals) scoped to `apps/web`, keeping the typescript-eslint parser.
- Makefile: new `web`, `e2e`, `lighthouse` targets.

### Tests run

- `pnpm --filter web lint typecheck build`: lint clean (Next, React, hooks and a11y rules confirmed active), `tsc` clean, build succeeds (21 routes; 10 case studies prerendered).
- Playwright: 16/16.
  - Home: hero, 7 tiles, featured projects; tiles link to Lab anchors.
  - Projects: the Stripe chip narrows the list and sets `?stack=Stripe`; search; a URL filter applies on load.
  - Case study: renders problem, a 3-layer diagram and stack; an unknown slug returns 404.
  - Theme toggles and persists across navigation.
  - Contact: validation errors without submitting; the honeypot is off-screen, inside `aria-hidden` and not focusable.
  - Security headers, sitemap, robots and OG image.
- Screenshots: `docs/screenshots/phase-8/{home,projects}-{light,dark}.png`.
- **Lighthouse CI (desktop, 3 runs each): `/` and `/projects` both score Performance 100, Accessibility 100, Best Practices 100, SEO 100** (budgets: ≥ 90 and ≥ 95).
- Gateway 140 (10 new contact tests), contracts 121, catalog 97; `make lint typecheck test` and `pnpm fmt:check` → exit 0.

### Issues / decisions / deviations

- Found through the screenshots and fixed: the bento tiles started at `opacity: 0` and faded in on scroll, so full-page screenshots, crawlers and no-JS visitors saw an empty grid. They now only slide.
- Found by Lighthouse and fixed: `/projects` had CLS 0.878. `useSearchParams` caused a client-side-rendering bailout (a "Loading…" placeholder, then the grid). Filters are now read on the server and URL updates use `history.replaceState`. CLS is 0 and Performance went from 76 to 100.
- Found by Lighthouse and fixed: heading order on `/projects` (h1 → h3). Cards now take a heading level.
- `eslint-config-next` declares ESLint ≤ 9. Under ESLint 10 its parser override crashed typescript-eslint rules, so the override is stripped. The rules themselves work.
- The shared `.env` is loaded by `next.config.ts`; server-only secrets (`WEB_SERVICE_KEY`) are never exposed as `NEXT_PUBLIC_`.
- Placeholders to replace: about bio and achievements, `resume.pdf`, profile links in `lib/site.ts`, and the seed project and case-study text.

---

## ✅ CHECKPOINT 9 — The Lab (interactive skill demos)

Branch: phase-9-lab Commit: 2a6ac6e (merged into master as db0d8ff)

### Built

- **Shared Lab plumbing** (`apps/web/components/lab`, `lib/lab`):
  - `labFetch` and `useRequestLog` record method, URL, status, client latency, the key headers (`X-Request-Id`, `X-Response-Time`, `X-Service`, `X-Cache`, `RateLimit-*`, `Retry-After`) and the parsed body.
  - `<RequestConsole/>`: newest first, rows expand from the keyboard into headers and pretty JSON.
  - SVG `RateChart` and an animated `BarRace`.
- **Panels:**
  1. **Payments:** server tiers with a mode badge, Idempotency-Key checkout, then the simulated checkout, then `/lab/payments/success`, which polls the webhook timeline until paid. Animated events, recent orders, test-card hint.
  2. **Auth & security:** register a random demo user; JWT claims with a live expiry countdown; security-headers checklist; rotate refresh token; simulate theft (shows 200 / 401 / 401 and proves the old access token is revoked).
  3. **Rate limiter:** fires 30 requests at a separate 20/min bucket; live per-request chart (bar height = `RateLimit-Remaining`).
  4. **Cache:** invalidate (gateway → catalog with the service key), then MISS vs HIT with server and round-trip timings.
  5. **Polyglot race:** pick `n`, call Express, FastAPI and Go in parallel, animated bars, agreement check; Go worker-pool slider calling `/bench/concurrency`.
  6. **Data stores:** what lives where, with live counts from Postgres, Mongo and Redis.
- **Backend additions:**
  - Gateway:
    - `GET /lab/rate-limit/ping` (own bucket, mounted before the global limiter).
    - `POST /lab/cache/invalidate` (needs `CATALOG_URL` and `CATALOG_SERVICE_API_KEY`).
    - `GET /lab/data/counts`.
    - `POST /auth/lab/simulate-theft` (real rotation code; rate-limited and fails closed).
  - Catalog: CORS allowlist (GET only), `GET /meta`, `POST /cache/invalidate` (service key).
  - Engine: CORS middleware (allowlist, preflight).
  - Contracts: zod and OpenAPI for all of these, sync-tested.
- New env: `NEXT_PUBLIC_CATALOG_URL`, `NEXT_PUBLIC_ENGINE_URL`; `CORS_ORIGINS` passed to the catalog and engine; gateway `CATALOG_URL` and `CATALOG_SERVICE_API_KEY`.

### Tests run

- Web unit tests (Vitest + Testing Library, jsdom): 17/17 for RequestConsole (rendering, keyboard expand, errors, clear), RateChart and BarRace (bars, colours, heights, accessible summary, fastest marker), and `labFetch` (headers allowlist, latency, non-JSON, network errors).
- Playwright: 23/23 (7 Lab + 16 smoke).
  - Payments complete through the real Webhook Relay bucket to "paid" on the timeline page.
  - Auth: rotate and theft.
  - Rate limiter: 20 → 200 then 429.
  - Cache: MISS → HIT.
  - Polyglot: all three agree on 5,133 primes, and the worker pool reports throughput.
  - Data: live counts.
  - **Keyboard-only:** every panel reached with Tab and operated with Enter, Space or arrow keys; console rows expand.
- Gateway 149 (8 new Lab tests, 2 simulator regressions), catalog 101 (5 new), engine CORS and config tests, contracts 125.
- `make lint typecheck test` and `pnpm fmt:check` → exit 0.
- Screenshots: `docs/screenshots/phase-9/*.png` (8 panel shots). Playwright HTML report in `apps/web/playwright-report/` (git-ignored, regenerate with `make e2e`).

### Issues / decisions / deviations

- **Bug found and fixed (browser-only):** helmet's `Referrer-Policy: no-referrer` makes browsers send `Origin: null` on form POSTs, so the gateway's CORS rejected the simulated checkout's Pay button. The simulated pages now send `Referrer-Policy: same-origin`, with regression tests.
- **Bug found and fixed:** with asynchronous delivery (Webhook Relay), the simulator's return link sent paid orders to the cancel page. It now always returns to the success page, which polls.
- **Contract:** `CheckoutSessionResponse.url` now accepts http as well as https (the local simulated checkout is http; the URL always comes from our own gateway).
- **Tuning:** the global per-IP limit went from 20 to **120/min**. A visitor exploring the Lab would hit 20 within a minute. Strict per-feature limits are unchanged, and the Phase 3 "21st → 429" test still pins 20 explicitly.
- e2e: Playwright now serves on :3000 (the origin `CORS_ORIGINS` allows), and a global setup resets local `rl:gateway:*` buckets before each run.

---

## ✅ CHECKPOINT 10 — Vite + React + TanStack dashboard

Branch: phase-10-dashboard Commit: daace40 (merged into master as b99249c)

### Built

- **`apps/dashboard`** (Vite 8, React 19, TypeScript, Tailwind 4, same tokens as the site):
  - TanStack **Router**: file-based routes (`src/routes`), typed zod search params with safe fallbacks (`/orders?status=&sort=&dir=&page=`, `/projects?q=&category=`, `/login?redirect=` same-origin only), and an auth guard on a pathless `_app` layout.
  - TanStack **Query**: per-mode cache keys, 5s health polling, optimistic project edit and delete with rollback, refetch on settle.
  - TanStack **Table**: orders sorting, free-text and status filters, pagination; all state lives in the URL.
  - Views: Overview (health board for gateway/catalog/engine `/ready`, order and revenue tiles, SVG visit charts from the engine), Orders, Projects list/new/edit/delete.
  - Auth client: access token only in memory, refresh through the httpOnly cookie on reload, **single-flight refresh** (rotation + reuse detection would otherwise revoke the family), admin-only (other roles are signed out again).
  - **Demo mode** (`/demo`, linked from a new "Admin dashboard" section in the Lab): public endpoints only (anonymized order feed, public catalog), every write disabled in the UI and refused in the API layer.
- **Gateway:** `requireRole`, `/admin/orders`, `/admin/projects` (GET/POST/PATCH/DELETE forwarded to the catalog with the service key, validated first), fire-and-forget website revalidation after writes, `seed:admin` script (`make seed-admin`, from `ADMIN_EMAIL`/`ADMIN_PASSWORD`).
- **Catalog:** `DELETE /projects/{slug}` (service key, invalidates the cache).
- **Web:** `POST /api/revalidate` (constant-time `X-Web-Key` check, `revalidateTag('catalog', { expire: 0 })`).
- **Contracts:** OpenAPI for the admin paths (bearer), catalog delete, shared `ServiceUnavailable` response; zod `VisitStats`; sync tests.
- **Compose:** gateway gets `WEB_REVALIDATE_URL` (host.docker.internal) and `extra_hosts`. Makefile: `dashboard`, `e2e-dashboard`, `seed-admin`.

### Tests run

- Dashboard unit (Vitest + Testing Library + MSW 3): 30/30. Table sorting, filtering, search, pagination, junk URL values; optimistic edit kept on success and rolled back on 503; optimistic delete rollback; demo writes refused without a request; health polling, 503 = "unavailable", network error = down; single-flight refresh on parallel 401s; non-admin refused; session restore; form validation and minimal patches.
- Playwright (dashboard + site production builds): 4/4.
  - Signed-out deep link goes to login and back to the same page with search params.
  - Admin edits a project; the warmed website `/projects` shows the edit after revalidation; reverted the same way.
  - A non-admin account is refused, and its session is gone after reload.
  - Lab → demo: badge, all services ok, orders and projects read-only.
- Gateway 160 (11 new admin tests), catalog 102, contracts 134, web 22 (5 new), engine race tests.
- `make up lint typecheck test`, `pnpm fmt:check`, `pnpm --filter dashboard build` → exit 0.
- Screenshots: `docs/screenshots/phase-10/` (orders table, projects list, project edit, demo overview).

### Issues / decisions / deviations

- **Bug found and fixed (Phase 5 test):** `simulated.test.ts` deleted every `cs_test_sim%` order, wiping real Lab checkouts in the shared dev DB. It now only deletes rows created since it started (using the DB clock).
- **MSW 3** renamed `onUnhandledRequest` to `onUnhandledFrame`; the old option was silently ignored until the typecheck caught it. Vitest declares an optional `msw@^2` peer for browser mode; we only use `msw/node`, so the warning is harmless.
- `react-hooks/incompatible-library` is disabled on the single `useReactTable` call (no React Compiler in this app).
- Makefile `help` skipped targets with digits (`e2e`); fixed.
- The dashboard edits the main project fields; case-study extras (metrics, images, problem/solution, architecture) are kept as-is.
- Seeded 10 orders through the real simulated checkout for the screenshots.

---

## ✅ CHECKPOINT 11 — Full Docker stack & CI

Branch: phase-11-ci Commits: ad0e008, cb370bb, 2943c74 (merged into master as 0b844f9) — PR #1: https://github.com/JasDevPH/JasDev-Interactive-Portfolio/pull/1

### Built

- **One-command stack:** `make full` (= `docker compose --profile full up --build --wait`) runs Postgres, Mongo, Redis, gateway, catalog, engine (with their migrate jobs), a one-shot `catalog-seed`, the **website** (:3000) and the **dashboard** (:5173). `make env` (run automatically) creates `.env` with **random secrets** for every placeholder, because the services refuse placeholder secrets in production mode. `PROJECT=` runs an isolated copy.
- **New images:**
  - `apps/web/Dockerfile`: Next.js standalone, non-root, browser URLs as build args, server-side calls on the compose network.
  - `apps/dashboard/Dockerfile`: Vite build on unprivileged nginx 1.30.5 with a strict CSP (`script-src 'self'`; the inline theme script moved to `/theme.js`), SPA fallback and immutable asset caching.
  - All app containers: read-only root filesystem, `cap_drop: ALL`, `no-new-privileges`.
- **Web:** if the catalog is unreachable while `next build` prerenders (as inside `docker build`), the home page and sitemap render per request instead of baking in an empty catalog. Local builds stay static with ISR.
- **CI** (`.github/workflows/ci.yml`; actions pinned by SHA, `contents: read`, no secrets):
  - static: `make lint`, `make typecheck`, `pnpm fmt:check`
  - tests: Postgres/Mongo/Redis **service containers**, least-privilege init applied by `scripts/ci-init-services.sh`, gateway and engine migrations, catalog started, then all JS suites, pytest and `go test -race`
  - audit: `pnpm audit --prod` (high+), dev audit report-only, `pip-audit` on the hashed lock, `govulncheck`
  - images: all 5 built, **Trivy** fails on fixable HIGH/CRITICAL
  - stack: `make env && make full` on a clean runner, then a smoke test
- **Dependabot:** weekly grouped updates for npm, uv, gomod, the 5 Dockerfiles, compose and Actions.

### Tests run

- **CI green on PR #1**, run https://github.com/JasDevPH/JasDev-Interactive-Portfolio/actions/runs/38051486250: 9/9 jobs. Contracts 134, gateway 160, web 22, dashboard 30, catalog 102, engine race tests; audits clean; Trivy clean on all 5 images; full stack healthy from a clean checkout.
- **Fresh clone on this machine:** cloned the branch, ran `make full PROJECT=jasdev-fresh` with empty volumes → `.env` generated, all 8 containers healthy, home page shows projects, dashboard serves, gateway → web revalidation returns 200. Torn down afterwards.
- Local: `make lint typecheck test`, `pnpm fmt:check`, actionlint → exit 0.

### Issues / decisions / deviations

- **Security fixes from the new scanners:**
  - Trivy: the npm bundled in `node:24.21-alpine` (brace-expansion, ip-address, tar, undici). npm and corepack are now removed from runtime images (unused there).
  - Trivy: `libtiff` in the nginx base. Fixed by `apk upgrade` in the runtime stages.
  - govulncheck: Go 1.27.0 stdlib (10 advisories) and `golang.org/x/text` 0.38. Fixed with `toolchain go1.27.2` and x/text 0.41.0. x/tools went to 0.51.0, because staticcheck could not read Go 1.27.2 export data with 0.48.
- **Audit fully clean (follow-up fix):** `@lhci/cli` (it pinned Lighthouse 12, pulling in vulnerable tmp, uuid, extract-zip, basic-ftp and sprintf-js) was replaced by `apps/web/scripts/lighthouse.mjs` on Lighthouse 13.5 with the same budgets: `/` 96/100/100/100 and `/projects` 100/100/100/100. drizzle-kit's legacy esbuild is overridden to ^0.25.4 (`drizzle-kit check` still passes). One reviewed exception: braces GHSA-vfj7-8cjw-p6xm has no patched release and is only reached by lint-time globbing of fixed patterns, documented in `pnpm-workspace.yaml`. CI now gates on the **full** audit (dev included) at moderate and above.
- **Found by the clean runner:**
  - placeholder secrets were refused in production mode (fixed by `make env` generating secrets)
  - `catalog-seed` was pulled instead of built (given a build section)
  - two admin tests relied on seed data (they now create their own)
- **Pushed `master`** (phases 0–10, 25 commits) to GitHub, with your approval, after a history scan for secrets (none found).
- **Admin seeded by `make full` (follow-up fix):** a one-shot `gateway-seed-admin` job upserts the admin from `.env`. `make env` generates a random `ADMIN_PASSWORD`, and `seed-admin` refuses placeholder passwords in production. `make full` prints the admin email and points to `.env` for the password. Verified: login 200, role admin, `/admin/orders` 200; CI run https://github.com/JasDevPH/JasDev-Interactive-Portfolio/actions/runs/38058468399 is green.

---

## ✅ CHECKPOINT 12 — Production deployment

Branch: phase-12-deploy (b1c3cf9 … 98e9791). Runbook: `docs/DEPLOY.md`.

### Live

| Piece     | URL                                                 | Where                                      |
| --------- | --------------------------------------------------- | ------------------------------------------ |
| Website   | https://jayarnonsinahunon.site (www. redirects)     | Vercel (functions in `sin1`)               |
| Dashboard | https://dash.jayarnonsinahunon.site                 | Vercel                                     |
| Gateway   | https://api.jayarnonsinahunon.site                  | Railway, Singapore                         |
| Catalog   | https://catalog.jayarnonsinahunon.site              | Railway, Singapore                         |
| Engine    | https://engine.jayarnonsinahunon.site               | Railway, Singapore                         |
| Postgres  | Neon `jasdev-portfolio` (PG 18, aws-ap-southeast-1) | app role pooled + `verify-full`            |
| MongoDB   | Atlas M0 `jasdev` (AWS ap-southeast-1)              | `catalog_app`: readWrite on `catalog` only |
| Redis     | Upstash `jasdev` (TLS, primary ap-southeast-1)      | shared, prefixed keys                      |
| Webhooks  | Webhook Relay `stripe-portfolio-prod` → gateway     | public output, no agent                    |

### Built

- **Gateway:** refresh cookie configurable with `COOKIE_SAMESITE` / `COOKIE_PARTITIONED`. Production uses `None` + `Partitioned` (the frontends and API are different sites without a custom domain). CSRF is still blocked by the CORS allowlist (tests for attributes, logout clearing and refused foreign origins).
- **Least privilege on Neon:**
  - the roles script runs as Neon's non-superuser owner (`createrole_self_grant`); tested on PG 17 and 18 in throwaway containers
  - the services only get the DML-only app role on the pooled endpoint
  - migrations run from `scripts/prod.sh migrate` as the migrator
- **Scripts:**
  - `scripts/prod.sh`: init secrets, roles, migrate, seed, seed-admin, Railway/Vercel variables. Secrets go only over stdin or env, never argv or output.
  - `scripts/railway-setup.mjs`: Railway service settings through the API.
  - `scripts/smoke-prod.sh` (`make smoke-prod`).
- **Railway:** Dockerfile builds, `/ready` health check gating each deploy, restart on failure, Singapore. The catalog listens dual-stack (`CATALOG_HOST=::`) for the private network; the gateway reaches it at `catalog.railway.internal`.
- **Vercel:** monorepo projects (root dirs, Node 24, corepack for pnpm 10, files outside the root), connected to GitHub (production branch `master`). The dashboard `vercel.json` gives an SPA fallback and a CSP limited to the three API origins.

### Tests run

- `scripts/smoke-prod.sh` against production: **19 passed, 0 failed**, on the platform domains and again on the custom domain
  - health and ready for all 3 services (Postgres/Mongo/Redis ok)
  - `/bench/primes?n=100000` on all 3, all returning 9592
  - catalog `/projects`: 10 projects, cache HIT
  - CORS allows the website and refuses others (403); HSTS
  - website `/`, `/projects` (shows the catalog) and `/lab`
  - dashboard deep link, with its CSP
- **Payment end to end on production:** checkout 201, then the simulated page, then Pay, then the signed webhook via Webhook Relay; the order was **paid in 1.6 s** (platform domains) and **1.5 s** (custom domain).
- **Real browser (Chromium) on production:**
  - dashboard admin login, then a full reload keeps the session. Done first with the cross-site partitioned cookie, then on the custom domain with `refresh_token` host-only on `api.`, `SameSite=Strict; Secure; HttpOnly; Path=/auth`
  - Lab: register, refresh rotation, theft simulation (200, 401, 401: reuse detected, family revoked)
  - Lab payment through the UI shows "paid"
  - screenshots in `docs/screenshots/phase-12/`
- Local: gateway 167 (7 new cookie/CSRF tests), all other suites, lint/typecheck/format; shellcheck on the new scripts.

### Issues / decisions / deviations

- **Payments:** simulated mode plus Webhook Relay (no Stripe account, as agreed). The "Stripe test-mode webhook" item is covered by the relay bucket forwarding signed events to the production gateway.
- **Custom domain `jayarnonsinahunon.site`:** added after the first deploy, with DNS hosted on Vercel (nameservers set at Namecheap).
  - Root and `www.` serve the website; `dash.`, `api.`, `catalog.` and `engine.` the rest (CNAMEs and verification TXT records to Railway).
  - The website and API now share a site, so `prod.sh` derives `SameSite=Strict` (not partitioned). Platform domains would still get `None` + `Partitioned`.
  - The Webhook Relay output and the dashboard CSP point at the new hosts.
  - The old `*.vercel.app` / `*.up.railway.app` addresses still answer, but CORS only allows the new origins.
- **Railway deprecated `railway.toml`**, and its CLI `--service-config` silently did nothing, so service settings go through Railway's API (`scripts/railway-setup.mjs`).
- **Railway rejects generic BuildKit cache mounts** (it needs its own id prefix), so they were removed from the three Railway-built Dockerfiles; layer caching remains.
- **Found and fixed while deploying:**
  - Neon/Atlas URLs contain `&`, so `prod.sh` parses the env file instead of sourcing it
  - PowerShell UTF-8 BOMs
  - Git Bash path rewriting of container paths
- **Atlas network access is `0.0.0.0/0`:** Railway Hobby has no static egress IPs. Protected by a scoped user, a strong password and TLS. Railway Pro gives static IPs for a tight allowlist.
- **Deploy branches:** the Railway services deploy from `phase-12-deploy` until the merge; then they switch to `master`. Vercel production deploys after the merge come from GitHub `master`.
- **CLIs installed globally on request:** `neonctl` 8.3.5, `@upstash/cli` 1.5.0, Atlas CLI 1.59.1. Railway CLI updated to 5.64.2.

---

## ✅ FINAL CHECKPOINT — Phase 13: Polish & hardening

Branch: phase-13-polish (959f247 … 9520dd9). Deployed: services via `railway up` from the branch, website and dashboard to Vercel production.

### Built

- **Turnstile** on register, contact and checkout.
  - Gateway `requireHuman` (`services/gateway/src/middleware/turnstile.ts`) redeems `X-Turnstile-Token` with siteverify. It fails closed: 403 for a missing or rejected token, 503 if siteverify is unreachable.
  - Web `useTurnstile` hook (`apps/web/components/turnstile.tsx`), interaction-only. Used in the Lab auth and payments panels, and in the contact form (forwarded by the server action).
- **Per-IP limits on the catalog and engine.** Same Redis sliding-window Lua script and headers as the gateway. `TRUST_PROXY` hop handling, because uvicorn and Go otherwise see only Railway's edge proxy.
  - `services/catalog/src/catalog/ratelimit.py`, `services/engine/internal/ratelimit/`
- **Nightly cleanup** (18:00 UTC, once per day via a date-keyed Redis lock):
  - gateway: orders and webhook event ids older than 30 days (`services/gateway/src/jobs/nightly.ts`)
  - engine: visits older than 90 days (`services/engine/internal/stats/cleanup.go`)
- **Observability:**
  - real JSON logs and an access line in the catalog (`logs.py`)
  - Sentry in all five apps: errors only, no PII or frame locals, credential headers scrubbed, lazy in browsers
  - hourly uptime workflow (`.github/workflows/uptime.yml`)
- **Analytics:** Vercel Web Analytics, with query strings stripped (`apps/web/components/analytics.tsx`).
- **Accessibility:** axe-core WCAG 2.2 A/AA checks on 7 pages at 1280 px and 390 px (`apps/web/e2e/a11y.spec.ts`).
- **Docs:** root `README.md` (case study, mermaid architecture, security practices, local setup); ADRs 0005 (llms.txt + ARD), 0006 (abuse protection), 0007 (observability).

### Tests run

- **Gateway:** 199 passed. New: Turnstile (10), nightly job (4), Sentry (3).
- **Catalog:** 117 passed. New: rate limit (11), logs (2), Sentry (2). Ruff and mypy clean.
- **Engine:** `make test-engine` (`-race`, real Postgres/Redis), all packages ok. New: rate limit, nightly cleanup, Sentry.
- **Web:** unit 36 passed.
- **Web e2e:**
  - smoke 20/20, including a Turnstile token check with Cloudflare's test key
  - Lab 7/7 against a gateway enforcing Turnstile with test keys
  - axe 14/14 with zero violations
- **Dashboard:** 34 passed.
- **Production:**
  - `scripts/smoke-prod.sh`: 19/19
  - catalog and engine send `RateLimit-Limit: 120`
  - the gateway rejects tokenless writes (403)
  - siteverify reached with the real secret (`invalid-input-response` for a fake token)
  - the owner completed a real Lab checkout and a contact message through Turnstile
- **PageSpeed (owner):**
  - mobile: 99 performance, 100 accessibility, best practices and SEO, Agentic Browsing 4/4
  - desktop dropped to 75: Sentry's browser chunk loaded on idle inside the measurement window. Fixed in 9520dd9 (it now loads on the first interaction or error); desktop re-run pending.

### Issues / decisions / deviations

- **Uptime runs hourly, not every 15 minutes.** The repo is private, and 15-minute runs would use about 2,900 Actions minutes a month, over the free quota.
- **Sentry:**
  - SDK versions are pinned to releases at least two weeks old (`@sentry/*` 11.2.0, `sentry-sdk` 2.71.0, `sentry-go` v0.49.0).
  - No source-map upload yet (needs a Sentry auth token in the build).
  - The catalog test caught frame locals carrying raw ASGI headers; `include_local_variables=False` fixes it.
- **Visit stats:** the engine's all-time visit total now covers the 90-day retention window.
- **Deploy branches:** the services were deployed from this branch with `railway up`; after the merge, Railway (on `master`) and Vercel deploy from `master` as before. The uptime workflow can only be dispatched once it is on `master`.
