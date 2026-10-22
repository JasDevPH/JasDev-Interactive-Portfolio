# JasDev Interactive Portfolio

**Live:** [jayarnonsinahunon.site](https://jayarnonsinahunon.site) · **Lab:** [jayarnonsinahunon.site/lab](https://jayarnonsinahunon.site/lab)

A portfolio that proves its claims. Visitors can browse case studies, and they can also open the
**Lab** and run real requests against deployed backends written in **TypeScript, Python and Go**:
a payment with signed webhooks, JWT auth with refresh-token theft detection, Redis rate limiting
and caching, and the same API contract raced across three languages. Every response shows its
status, headers and timing.

This README is the case study: what was built, how it fits together, and the engineering decisions
behind it.

---

## The problem

A portfolio usually lists skills ("Stripe, Redis, Go, security") with nothing to back them up.
Reviewers can't tell whether "built payments" means a tutorial or a production integration.

**Goal:** make each claim checkable in under a minute, from a phone, without an account, while
keeping the site fast, accessible and safe to leave open to the internet.

## What it does

| Area                               | What a visitor can do                                                                                                                                                              |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Work**                           | Filter and search case studies (stack chips, categories, URL-shareable filters), then read case-study pages with architecture diagrams.                                            |
| **Lab: Payments**                  | Server-priced checkout, then signed webhook, then an idempotent order state machine, with the event timeline drawn live. See [ADR 0003](docs/adr/0003-payments-simulated-mode.md). |
| **Lab: Auth**                      | Register a throwaway user and inspect the JWT. Rotate refresh tokens, then simulate theft to watch the whole token family get revoked.                                             |
| **Lab: Polyglot**                  | The same `/bench/primes` contract in Express, FastAPI and Go, called in parallel.                                                                                                  |
| **Lab: Rate limit / Cache / Data** | Watch 429s arrive with `RateLimit-*` headers, compare cache HIT and MISS latency, and see Postgres, MongoDB and Redis each used where it fits.                                     |
| **Contact**                        | Validated form, then an email confirmation, then a reply thread in the admin dashboard inbox.                                                                                      |
| **Dashboard**                      | Admin app (Vite + TanStack Router/Query/Table): catalog CRUD, orders, inquiries inbox, service health.                                                                             |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    V[Visitor]
    A[Admin]
  end

  subgraph Vercel
    W["Website<br/>Next.js 16 · React 19<br/>jayarnonsinahunon.site"]
    D["Dashboard<br/>Vite · TanStack<br/>dash."]
  end

  subgraph Railway["Railway (Docker, Singapore)"]
    G["Gateway<br/>Express · TypeScript<br/>api."]
    C["Catalog<br/>FastAPI · Python<br/>catalog."]
    E["Engine<br/>Go<br/>engine."]
  end

  subgraph Data["Managed data"]
    PG[("Postgres<br/>Neon")]
    MG[("MongoDB<br/>Atlas")]
    RD[("Redis<br/>Upstash")]
  end

  EXT1[Cloudflare Turnstile]
  EXT2[Resend email]
  EXT3[Webhook Relay]

  V --> W
  A --> D
  W -- "SSR (cached)" --> C
  W -- "server action" --> G
  V -. "Lab calls (CORS allowlist)" .-> G & C & E
  D --> G & C & E
  G --> PG & RD
  G -- service key --> C
  C --> MG & RD
  E --> PG & RD
  G -- siteverify --> EXT1
  G <--> EXT2
  G -. signed webhooks .-> EXT3 -. relay .-> G
```

- **Website:** server-renders from the catalog, with data cached and revalidated on admin writes.
  The Lab calls the services directly from the browser, through an exact-match CORS allowlist.
- **Gateway:** owns auth, payments, contact, email and the admin APIs. It is the only caller
  allowed to write to the catalog (service key).
- **Catalog and engine:** independent services with their own data stores and least-privilege
  database roles.
- **Shared contracts:** zod schemas and OpenAPI specs live in `packages/contracts`. Python and Go
  mirror the error codes and headers, so every service answers in the same shape:
  `{"error":{code,message,requestId}}`, with `X-Request-Id`.

## Tech stack

| Layer     | Choices                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- |
| Website   | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Motion |
| Dashboard | Vite, React 19, TanStack Router / Query / Table                                             |
| Gateway   | Express 5, TypeScript (Node 24, native TS), Drizzle ORM, pino, zod                          |
| Catalog   | FastAPI, Pydantic v2, PyMongo async, uv                                                     |
| Engine    | Go (`net/http`, pgx, go-redis, slog)                                                        |
| Data      | Postgres (Neon), MongoDB (Atlas), Redis (Upstash)                                           |
| Infra     | Docker (non-root images), Docker Compose, GitHub Actions, Railway, Vercel                   |
| Quality   | Vitest, Playwright, axe-core, pytest, Go test (`-race`), Lighthouse, Redocly, Trivy         |

## Security practices

- **Auth:** argon2id password hashes, 15-minute access JWTs, rotating refresh tokens in
  `httpOnly` cookies with **reuse detection** (a replayed token revokes the whole family). Login
  and register limits fail closed if Redis is down. See [ADR 0002](docs/adr/0002-auth.md).
- **Payments:** the server sets prices (the client sends a tier id only). Webhook signatures are
  verified on the raw body. Event ids are stored `ON CONFLICT DO NOTHING`, so retries are
  idempotent. `Idempotency-Key` is supported on checkout. Live Stripe keys are refused in every
  mode.
- **Abuse protection (layered):**
  - Cloudflare Turnstile on register, contact and checkout. It fails closed.
  - Per-IP Redis sliding-window limits on all three services, plus stricter per-feature limits.
  - A honeypot on the contact form.
  - A nightly cleanup of demo data.
  - See [ADR 0006](docs/adr/0006-abuse-protection.md).
- **Input validation everywhere:** zod (TypeScript), Pydantic (Python) and strict query parsing
  (Go). Body size limits, parameterized queries only.
- **Least privilege:** separate migrator and runtime database roles (the runtime role can't run
  DDL or read migration history). Containers run as non-root. The catalog accepts writes only
  with the gateway's service key, compared in constant time.
- **Transport and browser:** HTTPS only, exact-match CORS allowlist, `SameSite=Strict` cookies on
  the shared registrable domain, security headers (`nosniff`, `X-Frame-Options: DENY`, referrer
  and permissions policies), and a CSP on the dashboard.
- **Privacy:** contact-form IPs are stored only as salted hashes. Messages are purged after 90
  days. Analytics are cookieless with query strings removed. Error reports carry no cookies,
  bodies, user info or credential headers (each service has a test for this).
- **Supply chain:** lockfiles committed, exact versions pinned, CI actions pinned to commit SHAs,
  `pnpm audit` / `pip-audit` / `govulncheck`, and Trivy scans of every image.
- **Secrets:** never committed. Production values are set through stdin with `scripts/prod.sh`
  and never printed.

## Observability

- **Logs:** one JSON object per line in every service, with the same fields (`time`, `level`,
  `service`, `msg`, `requestId`, `status`, `durationMs`). The `X-Request-Id` returned to the
  browser finds the same request in every service's logs.
- **Errors:** Sentry in all five apps, errors only, and off without a DSN. The browser SDK loads
  lazily, so it costs nothing at first paint.
- **Uptime:** an hourly GitHub Actions run of [`scripts/smoke-prod.sh`](scripts/smoke-prod.sh).
  It opens an issue on failure and closes it on recovery.
- **Analytics:** Vercel Web Analytics (first-party, no cookies, no consent banner).
- See [ADR 0007](docs/adr/0007-observability.md).

## Quality bar

- **Lighthouse:** budgets enforced with `make lighthouse` (performance ≥ 90, accessibility ≥ 95);
  production has scored 100 on desktop and 98 performance / 100 accessibility on mobile.
- **Accessibility:**
  - Automated WCAG 2.2 A/AA checks with axe-core on every page at 1280 px and 390 px.
  - Keyboard paths through the Lab are tested.
  - Reduced motion is respected.
  - Contrast is AA on the always-dark theme.
- **Tests:**
  - Gateway, catalog and engine run against real Postgres, MongoDB and Redis.
  - Playwright end-to-end tests cover the website and the dashboard.
  - CI runs the full Docker stack from a clean checkout.
- **For AI assistants:**
  - [`/llms.txt`](https://jayarnonsinahunon.site/llms.txt), generated from site data.
  - An [ARD manifest](https://jayarnonsinahunon.site/.well-known/ard.json) that describes the
    public projects API.
  - See [ADR 0005](docs/adr/0005-agent-discovery.md).

## Run it locally

Prerequisites: Docker, Node 24 with pnpm (via Corepack), [uv](https://docs.astral.sh/uv/) and Go.

```bash
corepack enable && pnpm install
make env        # creates .env from .env.example with random local secrets
make full       # databases + gateway + catalog + engine + website (:3000) + dashboard (:5173)
make seed       # load the sample projects
make seed-admin # dashboard login from ADMIN_EMAIL / ADMIN_PASSWORD in .env
```

Then open <http://localhost:3000> and <http://localhost:5173>.

- **Payments run in simulated mode by default.** No Stripe account is needed: the gateway signs
  Stripe-format webhooks itself.
- **Email, Turnstile and Sentry stay off** until you set their keys in `.env`. Every variable is
  documented in [`.env.example`](.env.example).

| Command                                     | What it does                                                                |
| ------------------------------------------- | --------------------------------------------------------------------------- |
| `make up`                                   | Infrastructure only (Postgres, MongoDB, Redis), waiting until it is healthy |
| `make test`                                 | Every test suite (JS, catalog, engine), then the infrastructure checks      |
| `make lint` / `make typecheck` / `make fmt` | Static checks for all three languages                                       |
| `make lighthouse`                           | Lighthouse budgets against a production build                               |
| `make polyglot`                             | Confirms all three services agree on `/bench/primes`                        |
| `make smoke-prod`                           | Smoke test against production                                               |
| `make help`                                 | Every target                                                                |

## Repository layout

```
apps/
  web/          Next.js website + Lab
  dashboard/    Vite + TanStack admin dashboard
services/
  gateway/      Express + TypeScript: auth, payments, contact, email, admin
  catalog/      FastAPI + MongoDB: projects
  engine/       Go + Postgres: benchmarks, visit stats
packages/
  contracts/    zod schemas, OpenAPI specs, shared fixtures
infra/          docker-compose.yml, Postgres init (roles and grants)
scripts/        prod.sh (deploy variables), smoke-prod.sh, Railway setup
docs/           build plan, progress log, deploy guide, ADRs
```

## Decisions

| ADR                                              | Decision                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| [0001](docs/adr/0001-monorepo.md)                | One monorepo: pnpm workspaces, uv and Go modules side by side                    |
| [0002](docs/adr/0002-auth.md)                    | JWT access tokens with rotating, reuse-detecting refresh tokens                  |
| [0003](docs/adr/0003-payments-simulated-mode.md) | Simulated Stripe mode with real signatures, since no Stripe account is available |
| [0004](docs/adr/0004-catalog-pymongo-async.md)   | PyMongo's native async API for the catalog                                       |
| [0005](docs/adr/0005-agent-discovery.md)         | `llms.txt` and an ARD manifest for AI assistants and agents                      |
| [0006](docs/adr/0006-abuse-protection.md)        | Layered abuse protection: Turnstile, per-IP limits, nightly cleanup              |
| [0007](docs/adr/0007-observability.md)           | Observability on free tiers: logs, Sentry, uptime, analytics                     |

Deployment steps are in [docs/DEPLOY.md](docs/DEPLOY.md). The build history is in
[docs/PROGRESS.md](docs/PROGRESS.md).

---

Built by **Jay Arnon Sinahunon** ([JasDev](https://github.com/JasDevPH)) ·
[LinkedIn](https://www.linkedin.com/in/jay-arnon-sinahunon-418031278/) ·
[Contact](https://jayarnonsinahunon.site/contact)
