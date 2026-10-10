# JasDev Interactive Portfolio — Build Plan for Claude Code

> **How to use:** Put this file at `docs/BUILD_PLAN.md` in an empty repo. Then paste the **Kickoff Prompt** (bottom of this file) into Claude Code. After each checkpoint, reply `continue` (or give corrections). To resume in a new session, paste the **Resume Prompt**.

---

## 0. Project Summary (context for Claude Code)

I'm Jay (JasDev), an IT student and full-stack developer. I'm building an **interactive portfolio platform**. Visitors should be able to:

1. Browse my past projects through an interactive UI (filter, search, case-study pages).
2. Use a **live "Lab"** that calls **real, deployed backends** to show my skills:
   - **Stripe** payments (test mode checkout, webhooks, idempotency)
   - **Express / Node.js (TypeScript)**: API gateway, auth, security best practices
   - **FastAPI (Python)**: project catalog service on MongoDB
   - **Go**: high-performance engine service on Postgres
   - **Redis**: caching and rate limiting (visible hit/miss and 429 demos)
   - **MongoDB**, **Postgres (Neon in prod)**, and **Docker** for everything
   - **Next.js + TypeScript** (main site) and **Vite + React + TypeScript + TanStack** (Query, Router, Table) dashboard

### Decisions already made (do not change without asking)

| Area | Decision |
|---|---|
| Demo mode | **Live backends** (real APIs, Stripe **test mode only**) |
| Main frontend | **Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + Framer Motion** |
| Second frontend | **Vite + React + TS + TanStack Router/Query/Table** (ops dashboard) |
| Visual style | **Clean modern**: minimal, polished, bento grids, smooth subtle motion, light/dark mode |
| Hosting | **Vercel** (web + dashboard), **Railway or Fly.io** (Docker services), **Neon** (Postgres), **MongoDB Atlas**, **Upstash Redis** |
| Package manager | **pnpm workspaces** for JS/TS; **uv** for Python; Go modules |

### Repo layout

```
jasdev-portfolio/
├─ apps/
│  ├─ web/            # Next.js portfolio + Lab          (port 3000)
│  └─ dashboard/      # Vite React TanStack dashboard     (port 5173)
├─ services/
│  ├─ gateway/        # Express + TS: auth, Stripe, rate limit (port 4000)
│  ├─ catalog/        # FastAPI + MongoDB: projects        (port 8000)
│  └─ engine/         # Go + Postgres: bench/stats         (port 8080)
├─ packages/
│  └─ contracts/      # OpenAPI specs + shared TS types/zod schemas
├─ infra/
│  ├─ docker-compose.yml
│  └─ postgres/init/  # SQL init scripts
├─ docs/
│  ├─ BUILD_PLAN.md   # this file
│  ├─ PROGRESS.md     # checkpoint log (Claude Code maintains)
│  └─ adr/            # short architecture decision records
├─ .github/workflows/
├─ .env.example
└─ Makefile
```

---

## 1. Working Rules for Claude Code (follow every phase)

1. **One phase at a time.** Never start the next phase until I reply `continue`.
2. **Before coding**, post a short plan for the phase: the files you'll create, the dependencies you'll add (with reasons), and the commands you'll run.
3. **Branch per phase:** `git checkout -b phase-<N>-<slug>`. Use conventional commits. Merge to `main` only after the checkpoint passes and I approve.
4. **Build component by component** inside a phase. After each component, run its tests before moving on.
5. **Tests are mandatory.** Every phase has a **Tests** list. Run them yourself and paste the real output summary. Never claim a test passed without running it.
6. **On failure:** diagnose, fix, and re-run, up to 3 attempts. If it still fails, stop and report the error, what you tried, and your best hypothesis.
7. **Security defaults:**
   - Never commit secrets. Add new env vars to `.env.example` with placeholders.
   - Validate all input (zod, Pydantic, or Go struct validation).
   - Use parameterized queries only.
   - Use least-privilege DB users.
   - Containers run as non-root.
8. **Pin versions** (lockfiles committed). Ask me before adding any dependency that's not listed in the phase.
9. **Keep it runnable:** `make up` and `make test` must work at the end of every phase.
10. **Update `docs/PROGRESS.md`** at each checkpoint using the template in section 3.
11. **Explain briefly:** at each checkpoint, include a 3–6 step "how this works / how to run it" explanation so I learn the implementation.

---

## 2. Phases

### Phase 0 — Repo scaffold & conventions
**Build**
- pnpm workspace (`pnpm-workspace.yaml`), root `package.json` scripts, `.gitignore`, `.editorconfig`, `.nvmrc` (Node LTS)
- Prettier and ESLint (flat config) shared at the root, plus TS `tsconfig.base.json` (strict)
- `Makefile` targets: `up`, `down`, `logs`, `test`, `lint`, `typecheck`, `fmt`
- `.env.example` with all vars stubbed (filled in progressively)
- `docs/PROGRESS.md`, `docs/adr/0001-monorepo.md`

**Tests**
- `pnpm install` succeeds
- `pnpm lint` and `pnpm typecheck` succeed (empty workspace is OK)

**✅ Checkpoint 0:** Tree printed, commands green, PROGRESS.md created.

---

### Phase 1 — Local infrastructure (Docker)
**Build**
- `infra/docker-compose.yml` with services:
  - `postgres:16-alpine`
  - `mongo:7`
  - `redis:7-alpine` (with `requirepass` and AOF enabled)
- Healthchecks on all three; named volumes; ports bound to `127.0.0.1` only
- `infra/postgres/init/001_roles.sql`: create an app role with least privilege (not the superuser)
- `scripts/check-infra.sh`: waits for healthy, then pings each DB

**Tests**
- `make up` → `docker compose ps` shows all three **healthy**
- `scripts/check-infra.sh` exits 0 (`pg_isready`, mongosh ping, redis `PING` → `PONG`)
- Confirm the app role can connect but **cannot** `CREATE DATABASE`

**✅ Checkpoint 1:** Paste `docker compose ps` output and the script result.

---

### Phase 2 — Shared contracts
**Build**
- `packages/contracts`:
  - OpenAPI 3.1 specs for gateway, catalog, and engine
  - Shared zod schemas and TS types (Project, Order, ApiError, BenchResult)
- Standard error shape for **all** services: `{ error: { code, message, requestId } }`
- Standard headers: `X-Request-Id`, `X-Response-Time`, `X-Cache: HIT|MISS`, `X-Service: gateway|catalog|engine`
- The **Polyglot benchmark contract**: `GET /bench/primes?n=<int ≤ 200000>` returns `{ service, n, count, durationMs }`. It must be implemented identically in Express, FastAPI, and Go.

**Tests**
- OpenAPI specs validate (`@redocly/cli lint`)
- `pnpm --filter contracts test` (vitest): schemas accept valid and reject invalid fixtures

**✅ Checkpoint 2:** Specs lint clean; schema tests pass.

---

### Phase 3 — Express gateway: foundation & security
**Build** (`services/gateway`, TypeScript, Express 5)
- Structure: `src/{app.ts,server.ts,config/,routes/,middleware/,lib/,db/}`
- Config loaded and validated with zod at boot (fail fast on missing env)
- Middleware:
  - `helmet`
  - CORS allowlist from env
  - JSON body limit
  - request ID
  - `pino-http` logging (with redaction of auth headers and cookies)
  - centralized error handler
  - 404 handler
- **Redis sliding-window rate limiter** (custom, using a Lua script or a sorted set). It returns `RateLimit-*` headers and a 429 in the standard error shape.
- Postgres via **Drizzle ORM** with migrations; `pg` pool
- Routes: `GET /health` (liveness), `GET /ready` (checks PG + Redis), `GET /bench/primes`
- Graceful shutdown on SIGTERM (close server, pool, and redis)
- Multi-stage `Dockerfile` (non-root, `node:lts-alpine`); added to compose

**Tests** (vitest + supertest, using real PG/Redis from compose)
- `/health` 200; `/ready` 200, and 503 when Redis is stopped
- Rate limiter: the 21st request in a window returns 429 with headers
- Invalid query on `/bench/primes` returns 400 in the standard error shape
- Security headers present; disallowed CORS origin rejected
- `docker compose up gateway` → healthy

**✅ Checkpoint 3:** Test summary, `curl -i` sample of a 429 response, and container healthy.

---

### Phase 4 — Auth & security showcase (gateway)
**Build**
- `users` and `refresh_tokens` tables (Drizzle migration)
- `POST /auth/register` and `POST /auth/login`:
  - **argon2id** hashing
  - zod validation
  - generic error messages (no user enumeration)
  - login-specific rate limit
- Short-lived **access JWT** (15 min, `jose`, HS256 or EdDSA) plus a **refresh token** in an `httpOnly; Secure; SameSite=Strict` cookie
- **Refresh rotation with reuse detection:** tokens are stored hashed. If a revoked token is reused, the whole token family is revoked.
- `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
- `GET /lab/security/inspect`: returns the decoded JWT claims, token expiry, rotation family ID, and which security headers are active (data the UI will visualize)
- Demo users are auto-purged after 24h (scheduled cleanup job)

**Tests**
- Register → login → me → refresh → logout happy path
- Reused refresh token → 401, and the family is revoked
- Wrong password and unknown email return an **identical** response
- Expired access token → 401
- Brute-force login hits the rate limit

**✅ Checkpoint 4:** Test output plus a sequence diagram (mermaid) of the token rotation flow in `docs/adr/0002-auth.md`.

---

### Phase 5 — Stripe payments showcase (gateway)
**Build** (Stripe **test mode only**; refuse to boot if the key starts with `sk_live`)
- Products and prices defined **server-side** (e.g., "Buy Jay a coffee" tiers). **Never trust prices from the client.**
- `POST /payments/checkout-session`: creates a Stripe Checkout Session, with an `Idempotency-Key` header passed through to Stripe
- `POST /webhooks/stripe`:
  - **raw body** route
  - signature verification
  - handles `checkout.session.completed` and `payment_intent.payment_failed`
- `orders` and `stripe_events` tables. Processed event IDs are stored so webhooks are **idempotent** (duplicate deliveries are ignored).
- `GET /payments/orders/recent`: public, anonymized feed for the Lab UI
- `GET /lab/payments/timeline/:sessionId`: event timeline for visualization

**Tests**
- Unit: checkout handler with Stripe mocked; rejects a client-supplied amount
- Webhook: valid signature → 200 + order saved; bad signature → 400; same event twice → processed once (use `stripe.webhooks.generateTestHeaderString`)
**Local webhook delivery: Webhook Relay (not Stripe CLI)**
- Use **Webhook Relay** (https://my.webhookrelay.com) to forward Stripe test-mode webhooks to the local gateway.
- Forward command: `relay forward -b stripe-portfolio http://localhost:4000/webhooks/stripe`
- The public input URL it prints (`https://my.webhookrelay.com/v1/webhooks/<id>`) is registered in **Stripe Dashboard → Developers → Webhooks** (test mode) as the endpoint. Subscribe it to `checkout.session.completed` and `payment_intent.payment_failed`.
- The endpoint's **signing secret** (`whsec_...`) from the Stripe Dashboard goes in `.env` as `STRIPE_WEBHOOK_SECRET`.
- Webhook Relay preserves method, headers, and body. The gateway must still verify the signature against the **raw body**, so `express.raw()` stays on that route **before** any JSON parser.
- Optional: add a `webhookrelay` service to `infra/docker-compose.yml` under a `stripe` profile, using `RELAY_KEY` / `RELAY_SECRET` (from an access token created in Webhook Relay). It forwards to `http://gateway:4000/webhooks/stripe`, so no CLI is needed when running the stack in Docker.
  - Before writing it, check Webhook Relay's docs for the current agent image name and env vars.
  - Add `RELAY_KEY`, `RELAY_SECRET`, `RELAY_BUCKET` to `.env.example`.
- Add `docs/STRIPE_LOCAL_WEBHOOKS.md` with these steps.

- **Manual checkpoint (I do this):**
  1. Log in with `relay login`, or set the `RELAY_KEY` / `RELAY_SECRET` env vars.
  2. Run `relay forward -b stripe-portfolio http://localhost:4000/webhooks/stripe`.
  3. Paste the printed URL into Stripe Dashboard → Webhooks (test mode), then copy the endpoint's `whsec_` secret into `.env`.
  4. Restart the gateway.
  5. Pay with card `4242 4242 4242 4242` (any future expiry and any CVC).
  6. Confirm all three:
     - the request appears in the Webhook Relay logs
     - the gateway logs `signature verified`
     - the order appears in `/payments/orders/recent`
  7. Click **Resend** on the event in the Stripe Dashboard. Confirm the duplicate is ignored (idempotency).

**✅ Checkpoint 5:** Automated tests pass. Give me exact steps for the manual Webhook Relay + Stripe test, then wait for my confirmation.

---

### Phase 6 — FastAPI catalog service (MongoDB + Redis)
**Build** (`services/catalog`, Python 3.12, managed with `uv`)
- FastAPI, Pydantic v2 settings, **Motor** (async Mongo driver), `redis.asyncio`
- Collections: `projects` (title, slug, summary, role, stack[], category, highlights[], metrics[], links, images, featured, year)
- Endpoints:
  - `GET /projects` (filter by stack/category, text search, cursor pagination)
  - `GET /projects/{slug}`
  - `GET /stacks` (counts per technology)
  - `GET /bench/primes`
  - `/health`, `/ready`
- Redis cache-aside on list and detail calls (TTL 60s), with an `X-Cache` header. Invalidated on admin update.
- Admin write endpoints (`POST/PATCH /projects`) protected by a service-to-service API key. Used by the dashboard through the gateway, never exposed publicly.
- Mongo indexes: unique `slug`, text index, `stack`
- `scripts/seed.py` loading `seed/projects.json`. Seed with **placeholders I'll confirm**:
  - FieldSync AI Construction ERP
  - Synvora (AI trading journal)
  - AuthForge Social (AWS)
  - JAOS Marketing (AI SaaS for agencies)
  - Basepoint Engineering web platform (client work)
  - Multi-tenant HRIS (Creciendo internship)
  - Payroll & Attendance System (JEG Ventures)
  - DOST TRL assessment tool (hackathon)
  - ICT NQ Toolkit (Pine Script)
  - PageNova SaaS
- Dockerfile (slim, non-root, `uvicorn` with workers); added to compose

**Tests** (pytest + httpx AsyncClient + real Mongo/Redis)
- Filtering, search, and pagination are correct
- Second identical request returns `X-Cache: HIT`
- Admin endpoint 401 without the key
- `/bench/primes` output matches the contract
- `ruff` + `mypy` clean

**✅ Checkpoint 6:** Tests and lint output; ask me to review the seed descriptions.

---

### Phase 7 — Go engine service (Postgres + Redis)
**Build** (`services/engine`, Go 1.23+)
- `net/http` (Go 1.22+ routing) or `chi`; `pgx/v5` pool; `go-redis/v9`; `log/slog` JSON logs
- Context timeouts on every handler; graceful shutdown; request ID and recovery middleware
- Endpoints:
  - `GET /bench/primes` (contract)
  - `GET /stats/visits` with `POST /stats/visit` (stored in Postgres, aggregated, cached in Redis)
  - `GET /bench/concurrency?workers=&jobs=` (shows a goroutine worker pool; returns throughput)
  - `/health`, `/ready`
- Migrations with `golang-migrate`
- Distroless multi-stage Dockerfile; added to compose

**Tests**
- `go test ./... -race` with table-driven tests
- `go vet` and `staticcheck` clean
- Integration test against the compose Postgres and Redis
- All three services return **identical** `count` for the same `n` on `/bench/primes` (cross-service test script `scripts/polyglot-check.sh`)

**✅ Checkpoint 7:** Race-test output, and the polyglot check showing all three agree.

---

### Phase 8 — Next.js portfolio site (core pages)
**Build** (`apps/web`, Next.js App Router, TS strict)
- Tailwind, shadcn/ui, Framer Motion, `next-themes` (light/dark), `lucide-react`
- **Clean modern** design system:
  - neutral palette with one accent color
  - generous whitespace
  - Inter or Geist font
  - bento grid
  - subtle motion that respects `prefers-reduced-motion`
- Pages:
  - `/`: hero, animated bento "skills" grid (each tile links to a Lab demo), featured projects, CTA
  - `/projects`: interactive filter by stack chips plus search, animated layout transitions; data from the catalog service (server components, `revalidate`)
  - `/projects/[slug]`: case study (problem, role, architecture diagram, stack, results)
  - `/about`: bio, achievements, résumé download
  - `/contact`: form (Server Action + zod + honeypot + rate limit through the gateway)
- Typed API clients built from `packages/contracts`
- SEO: metadata API, OG images (`next/og`), sitemap, robots

**Tests**
- `pnpm --filter web lint typecheck build`
- Playwright smoke tests: home loads, project filter works, case study page renders, theme toggles
- Lighthouse (via `@lhci/cli`): Performance ≥ 90, Accessibility ≥ 95

**✅ Checkpoint 8:** Screenshots (Playwright) of `/` and `/projects` in both themes, plus Lighthouse scores.

---

### Phase 9 — The Lab (interactive skill demos in Next.js)
**Build** at `/lab`. Every panel shows a **live request console** (method, URL, status, latency, key headers, pretty JSON) as a reusable `<RequestConsole/>` component.

1. **Payments:**
   - pick a tier → Stripe Checkout (test) → return page
   - animated webhook event timeline
   - recent orders feed
   - test card hint shown
2. **Auth & Security:**
   - register/login a demo user
   - visualize JWT claims and an expiry countdown
   - "Rotate refresh token" button
   - "Simulate token theft" button that demonstrates reuse detection
   - security-headers checklist
3. **Rate Limiter:** a "Fire 30 requests" button with a live chart of 200s vs 429s and remaining-quota headers
4. **Cache:** fetch the same project twice and show MISS vs HIT latency side by side; "Invalidate" button
5. **Polyglot Race:**
   - pick `n`, then call Express, FastAPI, and Go in parallel
   - animated bar race of `durationMs`
   - Go concurrency worker-pool slider
6. **Data Stores:** an explainer card showing which DB holds what (Postgres/Neon: users/orders/visits; Mongo: projects; Redis: cache/limits), with live counts

**Tests**
- Playwright: each panel completes its main interaction against the local compose stack (Stripe panel uses mocked redirect in CI)
- Components unit-tested with Vitest + Testing Library (RequestConsole, charts)
- Keyboard-only navigation works on every panel

**✅ Checkpoint 9:** Short screen recording or screenshots per panel, plus a Playwright report.

---

### Phase 10 — Vite + React + TanStack dashboard
**Build** (`apps/dashboard`)
- Vite + React + TS
- TanStack **Router** (file-based, typed search params), TanStack **Query** (caching, optimistic updates), TanStack **Table** (sorting, filtering, pagination)
- Login through the gateway auth (an admin role, seeded only for me)
- Views:
  - Orders table
  - Projects CRUD (writes go through the gateway → catalog with the service key)
  - Visit stats charts
  - Service health board (polls `/ready` of all services)
- Read-only **"demo mode"** for visitors (sample admin experience with writes disabled), linked from the Lab

**Tests**
- Vitest + Testing Library for table and query hooks (MSW for API mocks)
- Playwright: login, edit a project, see the change reflected on `/projects` after cache invalidation
- `pnpm --filter dashboard build` succeeds

**✅ Checkpoint 10:** Test output plus screenshots of the orders table and projects CRUD.

---

### Phase 11 — Full Docker stack & CI
**Build**
- `docker compose --profile full up` runs all databases, all 3 services, and both frontends
- GitHub Actions:
  - lint, typecheck, and test for each workspace (with service containers for PG/Mongo/Redis)
  - build Docker images
  - `pnpm audit`, `pip-audit`, `govulncheck`
  - Trivy image scan
- Dependabot config

**Tests**
- Full stack comes up healthy from a clean clone with one command
- CI workflow passes on a PR (show the run link)

**✅ Checkpoint 11:** CI green; `make up` from a fresh clone works.

---

### Phase 12 — Production deployment
**Build / configure** (guide me step by step where account access is needed)
- **Neon:** prod database, branch for preview, least-privilege role, run migrations
- **MongoDB Atlas:** free cluster, IP allowlist / network rules, app user
- **Upstash Redis:** TLS URL
- **Railway or Fly.io:** deploy gateway, catalog, and engine from Dockerfiles; set env vars; health checks; private networking for service-to-service where possible
- **Vercel:** `apps/web` and `apps/dashboard` (custom subdomains, e.g. `lab.` / `dash.`)
- **Stripe:** test-mode webhook endpoint pointing at the prod gateway; update the signing secret
- Production CORS allowlist; secure cookies across subdomains

**Tests**
- `scripts/smoke-prod.sh`: hits all `/health` and `/ready` endpoints, `/bench/primes` on all 3 services, and catalog `/projects`
- Full Stripe test payment on production works end to end

**✅ Checkpoint 12:** Smoke script output against prod URLs.

---

### Phase 13 — Polish & hardening
- Abuse protection:
  - Cloudflare Turnstile on register, contact, and checkout
  - global per-IP limits
  - nightly demo-data cleanup
- Observability: structured logs, uptime monitor, error tracking (Sentry free tier)
- Accessibility pass, performance pass, analytics (privacy-friendly)
- Root `README.md` written as a case study: architecture diagram (mermaid), security practices list, how to run locally
- Final ADRs for key choices

**✅ Final Checkpoint:** Lighthouse, accessibility, and smoke results; README reviewed by me.

---

## 3. Checkpoint Report Template (Claude Code posts this, then STOPS)

```
## ✅ CHECKPOINT <N> — <Phase name>
Branch: phase-<N>-<slug>   Commit: <hash>

### Built
- <component> — <file paths>

### Tests run (real output summary)
- <command> → <pass/fail counts>

### How it works (3–6 steps)
1. ...

### How to run / verify yourself
- <commands>

### Issues / decisions / deviations
- ...

### Next phase preview
- Phase <N+1>: <one line>

Reply `continue` to proceed, or tell me what to change.
```

---

## 4. Prompts to paste into Claude Code

### Kickoff Prompt
```
Read docs/BUILD_PLAN.md fully. You are building my interactive portfolio exactly as specified there.
Follow the "Working Rules" in section 1 strictly.
Start with Phase 0 only: post your plan for the phase first, then build component by component,
run the tests, update docs/PROGRESS.md, and finish with the Checkpoint Report from section 3.
Then STOP and wait for me to reply "continue". Do not start Phase 1 on your own.
```

### Continue Prompt (after you review a checkpoint)
```
Checkpoint approved. Merge the phase branch into main, then start the next phase following docs/BUILD_PLAN.md. Same rules: plan first, build component by component, test, checkpoint report, then STOP.
```

### Resume Prompt (new session)
```
Read docs/BUILD_PLAN.md and docs/PROGRESS.md. Run `git status` and `git log --oneline -10`.
Tell me which phase we are on and whether its last checkpoint passed. Re-run that phase's tests to confirm the current state, then wait for my instruction.
```

### Fix Prompt (when something breaks)
```
Stop feature work. Reproduce the failure, show me the exact error, and explain the root cause in 2–3 sentences before changing code.
Fix it with the smallest change, add a regression test, re-run the phase's full test list, and post an updated checkpoint report.
```