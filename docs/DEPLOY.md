# Production deployment

How the portfolio runs in production, and how to set it up from scratch. Secrets live in two
places only: `deploy/.env.production` on your machine (git-ignored) and the platforms' variable
stores. They are never committed, pasted into chat, or passed on a command line.

## Topology

| Piece             | Where                       | Talks to                                                |
| ----------------- | --------------------------- | ------------------------------------------------------- |
| Website (Next.js) | Vercel, `apps/web`          | catalog (server side), gateway/catalog/engine (browser) |
| Dashboard (Vite)  | Vercel, `apps/dashboard`    | gateway, catalog, engine (browser)                      |
| Gateway (Express) | Railway, `services/gateway` | Neon, Upstash, catalog (private network), website       |
| Catalog (FastAPI) | Railway, `services/catalog` | Atlas, Upstash                                          |
| Engine (Go)       | Railway, `services/engine`  | Neon, Upstash                                           |
| Postgres          | Neon                        | app role (pooled, DML only), migrator (direct, DDL)     |
| MongoDB           | Atlas                       | `catalog_app` user, readWrite on `catalog` only         |
| Redis             | Upstash (TLS, `rediss://`)  | shared by the three services (separate key prefixes)    |
| Payment webhooks  | Webhook Relay bucket        | public output to `https://<gateway>/webhooks/stripe`    |

No custom domain: the frontends (`*.vercel.app`) and the API (`*.up.railway.app`) are different
sites, so the refresh cookie is `SameSite=None; Secure; Partitioned` (`COOKIE_SAMESITE=none`,
`COOKIE_PARTITIONED=true`). CSRF stays blocked because the gateway's CORS allowlist answers 403
to every other Origin before a route runs (tested in `services/gateway/test/cookies.test.ts`).
With a custom domain later, switch back to `strict`.

## One-time setup

Prerequisites: Docker running, and the images built locally (`make full` once). The helper
`scripts/prod.sh` runs every chore through those images.

1. **Secrets file.** `scripts/prod.sh init` creates `deploy/.env.production` with generated
   secrets (DB role passwords, JWT, service keys, webhook secret, admin password).
2. **Neon.** In your project, copy the **direct** (not pooled) connection string for
   `neondb_owner` into `NEON_OWNER_URL`. Then:
   - `scripts/prod.sh roles` creates `jasdev_migrator` (DDL) and `jasdev_app` (DML only)
   - `scripts/prod.sh migrate` applies the gateway and engine migrations as the migrator
     The services get the app role on the **pooled** host (`-pooler`), with `sslmode=verify-full`.
3. **MongoDB Atlas.**
   - Database Access: add user `catalog_app` with a generated password and the built-in
     role **readWrite** on database `catalog` only (Specific Privileges).
   - Network Access: Railway's outbound IPs are not fixed on the Hobby plan, so allow
     `0.0.0.0/0`; access is protected by the user password and TLS. (Railway Pro has static
     egress IPs if you want a tight allowlist.)
   - Put the `mongodb+srv://...` string (with `/catalog` as the database) in `MONGO_URL`,
     then run `scripts/prod.sh seed`.
4. **Upstash.** Create a Redis database (TLS on) and put its `rediss://` URL in `REDIS_URL`.
5. **Railway.**
   - `railway login`, then create the project and link it: `railway init` (or link an existing one).
   - Add three services from the GitHub repo, named exactly `gateway`, `catalog`, `engine`. For each, set
     Settings > Source > Root Directory and Config-as-code path:
     - gateway: root `/`, config `/services/gateway/railway.toml`
     - catalog: root `/services/catalog`, config `/services/catalog/railway.toml`
     - engine: root `/services/engine`, config `/services/engine/railway.toml`
   - Generate a public domain for each (Settings > Networking), and put them in
     `GATEWAY_URL`, `CATALOG_URL` and `ENGINE_URL`.
6. **Vercel.**
   - Import the repo twice: project `jasdev-web` with root `apps/web`, and project `jasdev-dashboard` with root
     `apps/dashboard`. Put their URLs in `WEB_URL` and `DASHBOARD_URL`.
   - Link both locally: `vercel link --cwd apps/web` and `vercel link --cwd apps/dashboard`.
7. **Webhook Relay.** Create a bucket (e.g. `stripe-portfolio-prod`) with an output to
   `https://<gateway>/webhooks/stripe` (public destination, no agent needed). Put the bucket's
   input URL in `SIMULATED_WEBHOOK_URL`.
8. **Variables and deploy.**
   - `scripts/prod.sh railway-vars` and `scripts/prod.sh vercel-vars`.
   - Then redeploy all five.
   - Run `scripts/prod.sh seed-admin` to create the dashboard login.
9. **Verify.**
   - `scripts/prod.sh urls && scripts/smoke-prod.sh`
   - Then make a payment in the Lab: Payments, then Pay, until it shows paid.

## Schema changes

The running services never hold the migrator credentials. Before deploying code that needs a new
migration, run `scripts/prod.sh migrate` (it is idempotent), then deploy.

## Rotating a secret

Change it in `deploy/.env.production`, re-run the matching `*-vars` command, and redeploy. For
the DB role passwords also run `ALTER ROLE ... PASSWORD` as `neondb_owner` first.
