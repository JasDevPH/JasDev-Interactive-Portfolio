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

## Domain

`jayarnonsinahunon.site`, DNS hosted on Vercel (nameservers `ns1/ns2.vercel-dns.com`, set at
the registrar):

| Address                          | Serves                   | DNS                                              |
| -------------------------------- | ------------------------ | ------------------------------------------------ |
| `jayarnonsinahunon.site`         | website                  | Vercel (automatic)                               |
| `www.jayarnonsinahunon.site`     | 308 redirect to the root | Vercel (automatic)                               |
| `dash.jayarnonsinahunon.site`    | dashboard                | Vercel (automatic)                               |
| `api.jayarnonsinahunon.site`     | gateway                  | CNAME to Railway + `_railway-verify.api` TXT     |
| `catalog.jayarnonsinahunon.site` | catalog                  | CNAME to Railway + `_railway-verify.catalog` TXT |
| `engine.jayarnonsinahunon.site`  | engine                   | CNAME to Railway + `_railway-verify.engine` TXT  |

Records: `vercel domains add`, then `vercel dns add <domain> <name> CNAME|TXT <value>` with the
values `railway domain <host> --service <name> --port <port> --json` prints.

**Cookie mode follows the URLs** (`scripts/prod.sh railway-vars`):

- Website and API on the same registrable domain (as now): `SameSite=Strict`, not partitioned.
  The browser never sends the refresh cookie on a cross-site request.
- Platform domains (`*.vercel.app` to `*.up.railway.app`, which are different sites):
  `SameSite=None; Secure; Partitioned`. CSRF is then blocked by the gateway's CORS allowlist,
  which answers 403 to every other Origin before a route runs (`services/gateway/test/cookies.test.ts`).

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
   - `railway login`, then `railway init --name jasdev-portfolio` (creates and links the project).
   - Add the services from the GitHub repo, named exactly as the script expects:
     `railway add --service gateway --repo <owner>/<repo>`, then the same for `catalog` and `engine`.
   - `node scripts/railway-setup.mjs` sets root directory, Dockerfile path, the `/ready` health
     check, restart policy and region (Singapore) through Railway's API. Railway deprecated
     `railway.toml`, and its CLI cannot set these fields, so this script is the source of truth.
   - Public domains: `railway domain --service gateway --port 4000`, then catalog `8000` and engine `8080`.
     Put them in `GATEWAY_URL`, `CATALOG_URL` and `ENGINE_URL`.
6. **Vercel.**
   - `vercel project add jasdev-web` and `vercel project add jasdev-dashboard`.
   - In each project's settings: root `apps/web` / `apps/dashboard`, framework Next.js / Vite, Node 24.x,
     "Include files outside the root directory" on, function region `sin1`. Then connect the GitHub repo
     (production branch `master`).
   - Put their URLs in `WEB_URL` and `DASHBOARD_URL`, and link both locally:
     `vercel link --project jasdev-web --cwd apps/web` (same for the dashboard).
   - `apps/dashboard/vercel.json` lists the three API origins in the CSP `connect-src`; update it if they change.
7. **Webhook Relay.**
   - `relay bucket create stripe-portfolio-prod`
   - `relay output create gateway-prod -b stripe-portfolio-prod -t public -d https://<gateway>/webhooks/stripe`
   - Put the bucket's input URL (from `relay input ls`) in `SIMULATED_WEBHOOK_URL`.
8. **Variables and deploy.**
   - `scripts/prod.sh railway-vars` and `scripts/prod.sh vercel-vars`.
   - Then redeploy all five.
   - Run `scripts/prod.sh seed-admin` to create the dashboard login.
9. **Verify.**
   - `scripts/prod.sh urls && scripts/smoke-prod.sh`
   - Then make a payment in the Lab: Payments, then Pay, until it shows paid.

## Email: contact form + dashboard inbox (Resend)

The contact form confirms each message to the visitor from `contact@`, emails the owner, and
the dashboard **Inbox** page reads and answers the conversations. Without these variables the
form still works (messages are stored) and the Inbox page answers 503.

1. **Domain.** Verify the domain for sending in Resend (DKIM and SPF records in Vercel DNS).
   Turn on receiving (`PATCH /domains/{id}` with `{"capabilities":{"receiving":"enabled"}}`),
   then add its MX record: `vercel dns add <domain> '' MX inbound-smtp.<region>.amazonaws.com 10`.
   The domain must have no other MX records.
2. **Inbox.** `resend inboxes create --email-address contact@<domain> --from-name "<your name>"`.
   Put its id in `RESEND_INBOX_ID` and the address in `CONTACT_INBOX_ADDRESS`.
3. **Key.** `resend api-keys create --name portfolio-gateway --permission full_access`
   (inboxes reject sending-only keys). Pipe the token into
   `railway variable set RESEND_API_KEY --stdin --service gateway` without printing it.
4. **Webhook.** `resend webhooks create --endpoint https://<gateway>/webhooks/resend --events inbox.email.received`.
   Pipe its signing secret into `RESEND_WEBHOOK_SECRET` the same way. Visitor replies then
   email the owner (`CONTACT_NOTIFY_EMAIL`) with a link to the inbox (`DASHBOARD_URL`).

## Schema changes

The running services never hold the migrator credentials. Before deploying code that needs a new
migration, run `scripts/prod.sh migrate` (it is idempotent), then deploy.

## Rotating a secret

Change it in `deploy/.env.production`, re-run the matching `*-vars` command, and redeploy. For
the DB role passwords also run `ALTER ROLE ... PASSWORD` as `neondb_owner` first.
