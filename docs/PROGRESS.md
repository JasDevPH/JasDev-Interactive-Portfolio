# Progress Log

Checkpoint log maintained by Claude Code. Newest checkpoint at the bottom.
Format follows section 3 of `docs/BUILD_PLAN.md`.

| Phase | Name                                   | Status                                  | Branch              |
| ----- | -------------------------------------- | --------------------------------------- | ------------------- |
| 0     | Repo scaffold & conventions            | ✅ Approved, merged into `master`       | `phase-0-scaffold`  |
| 1     | Local infrastructure (Docker)          | ✅ Approved, merged into `master`       | `phase-1-infra`     |
| 2     | Shared contracts                       | ✅ Approved, merged into `master`       | `phase-2-contracts` |
| 3     | Express gateway: foundation & security | ✅ Checkpoint posted, awaiting approval | `phase-3-gateway`   |
| 4     | Auth & security showcase (gateway)     | ⏳ Not started                          | —                   |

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

Branch: phase-3-gateway Commit: see `git log` (first commit on the branch)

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
