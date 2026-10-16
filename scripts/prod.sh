#!/usr/bin/env bash
# Production chores, run from your machine against the managed services. Reads
# deploy/.env.production (git-ignored). Secrets travel only as environment variables or stdin:
# never on a command line, never printed. Uses the images built by `make full`.
#
#   scripts/prod.sh init          create deploy/.env.production with generated secrets
#   scripts/prod.sh roles         create the least-privilege Postgres roles on Neon (once)
#   scripts/prod.sh migrate       gateway + engine migrations, as the migrator role
#   scripts/prod.sh seed          load the seed projects into Atlas (upsert by slug)
#   scripts/prod.sh seed-admin    create/update the dashboard admin
#   scripts/prod.sh railway-vars  set every Railway service variable (needs `railway login` + link)
#   scripts/prod.sh vercel-vars   set the Vercel env vars for apps/web and apps/dashboard
#   scripts/prod.sh urls          write deploy/prod-urls.env (public URLs) for smoke-prod.sh
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE=deploy/.env.production
# Git Bash on Windows would rewrite container paths like /app/... into C:/Program Files/Git/...
export MSYS_NO_PATHCONV=1
rand() { od -An -tx1 -N32 /dev/urandom | tr -d ' \n'; }

cmd_init() {
  [ -f "$ENV_FILE" ] && { echo "$ENV_FILE already exists, leaving it alone"; return; }
  umask 077
  while IFS= read -r line; do
    case "$line" in
      STRIPE_WEBHOOK_SECRET=generate) echo "STRIPE_WEBHOOK_SECRET=whsec_$(rand)" ;;
      *=generate) echo "${line%=generate}=$(rand)" ;;
      *) echo "$line" ;;
    esac
  done < deploy/production.env.example > "$ENV_FILE"
  echo "created $ENV_FILE (secrets generated). Now paste the provider URLs into it."
}

load() {
  [ -f "$ENV_FILE" ] || { echo "run: scripts/prod.sh init"; exit 1; }
  # Read KEY=VALUE lines literally (never `source`): connection strings contain & and ?.
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    case "$line" in
      '' | \#*) ;;
      *=*) export "${line%%=*}=${line#*=}" ;;
    esac
  done < "$ENV_FILE"
}

require() {
  local missing=()
  for v in "$@"; do [ -n "${!v:-}" ] || missing+=("$v"); done
  [ ${#missing[@]} -eq 0 ] || { echo "missing in $ENV_FILE: ${missing[*]}"; exit 1; }
}

# Neon: derive the app (pooled) and migrator (direct) URLs from the owner's direct URL.
neon_urls() {
  require NEON_OWNER_URL APP_DB_USER APP_DB_PASSWORD MIGRATOR_DB_USER MIGRATOR_DB_PASSWORD
  eval "$(node -e '
    const u = new URL(process.env.NEON_OWNER_URL);
    const host = u.hostname, db = u.pathname.slice(1) || "neondb";
    const [first, ...rest] = host.split(".");
    const pooled = (first.endsWith("-pooler") ? first : first + "-pooler") + "." + rest.join(".");
    const direct = host.replace("-pooler.", ".");
    const url = (user, pw, h) =>
      `postgres://${encodeURIComponent(user)}:${encodeURIComponent(pw)}@${h}/${db}?sslmode=verify-full`;
    const e = process.env;
    console.log(`export NEON_DB=${db}`);
    console.log(`export DATABASE_URL=${JSON.stringify(url(e.APP_DB_USER, e.APP_DB_PASSWORD, pooled))}`);
    console.log(`export MIGRATOR_DATABASE_URL=${JSON.stringify(url(e.MIGRATOR_DB_USER, e.MIGRATOR_DB_PASSWORD, direct))}`);
  ')"
}

cmd_roles() {
  load
  neon_urls
  # 001_roles.sql reads the role names/passwords and the database name via psql \getenv.
  POSTGRES_DB=$NEON_DB docker run --rm -i \
    -e NEON_OWNER_URL -e APP_DB_USER -e APP_DB_PASSWORD -e MIGRATOR_DB_USER -e MIGRATOR_DB_PASSWORD \
    -e POSTGRES_DB postgres:18-alpine \
    sh -c 'psql "$NEON_OWNER_URL" -v ON_ERROR_STOP=1 -q -f -' < infra/postgres/init/001_roles.sql
  echo "roles ready: $APP_DB_USER (DML only), $MIGRATOR_DB_USER (DDL)"
}

cmd_migrate() {
  load
  neon_urls
  docker run --rm -e MIGRATOR_DATABASE_URL jasdev/gateway:local node src/db/migrate.ts
  docker run --rm -e MIGRATOR_DATABASE_URL jasdev/engine:local migrate
}

cmd_seed() {
  load
  require MONGO_URL REDIS_URL CATALOG_SERVICE_API_KEY
  docker run --rm -e MONGO_URL -e REDIS_URL -e CATALOG_SERVICE_API_KEY \
    -e CATALOG_ENV=production -e MONGO_DB=catalog jasdev/catalog:local python /app/scripts/seed.py
}

cmd_seed_admin() {
  load
  neon_urls
  require ADMIN_EMAIL ADMIN_PASSWORD
  docker run --rm -e DATABASE_URL -e ADMIN_EMAIL -e ADMIN_PASSWORD -e NODE_ENV=production \
    jasdev/gateway:local node src/scripts/seed-admin.ts
}

# KEY=VALUE pairs per service. Values are expanded here and piped to the CLI on stdin.
# Optional values: printed only when set, so an empty line never wipes a value set by hand.
optional() { if [ -n "${2:-}" ]; then echo "$1=$2"; fi; }

# Source-map upload at build time (Vercel). The token is stored as a sensitive variable.
sentry_build_vars() {
  optional SENTRY_AUTH_TOKEN "${SENTRY_AUTH_TOKEN:-}"
  optional SENTRY_ORG "${SENTRY_ORG:-}"
}

gateway_vars() {
  cat <<EOF
NODE_ENV=production
LOG_LEVEL=info
PORT=4000
GATEWAY_PORT=4000
TRUST_PROXY=1
DATABASE_URL=$DATABASE_URL
REDIS_URL=$REDIS_URL
CORS_ORIGINS=$WEB_URL,$DASHBOARD_URL
JWT_SECRET=$JWT_SECRET
COOKIE_SAMESITE=$COOKIE_SAMESITE
COOKIE_PARTITIONED=$COOKIE_PARTITIONED
PAYMENTS_MODE=simulated
STRIPE_WEBHOOK_SECRET=$STRIPE_WEBHOOK_SECRET
STRIPE_SUCCESS_URL=$WEB_URL/lab/payments/success
STRIPE_CANCEL_URL=$WEB_URL/lab/payments
GATEWAY_PUBLIC_URL=$GATEWAY_URL
SIMULATED_WEBHOOK_URL=$SIMULATED_WEBHOOK_URL
WEB_SERVICE_KEY=$WEB_SERVICE_KEY
WEB_REVALIDATE_URL=$WEB_URL/api/revalidate
CATALOG_URL=http://catalog.railway.internal:8000
CATALOG_SERVICE_API_KEY=$CATALOG_SERVICE_API_KEY
DASHBOARD_URL=$DASHBOARD_URL
EOF
  # Email (Resend) only when filled in: an empty line here would wipe a value set by hand.
  local v
  for v in RESEND_API_KEY RESEND_INBOX_ID CONTACT_INBOX_ADDRESS CONTACT_NOTIFY_EMAIL \
    RESEND_WEBHOOK_SECRET TURNSTILE_SECRET_KEY; do
    if [ -n "${!v:-}" ]; then echo "$v=${!v}"; fi
  done
  optional SENTRY_DSN "${SENTRY_DSN_BACKEND:-}"
}
catalog_vars() {
  cat <<EOF
CATALOG_ENV=production
LOG_LEVEL=info
PORT=8000
CATALOG_HOST=::
CATALOG_WORKERS=2
MONGO_URL=$MONGO_URL
MONGO_DB=catalog
REDIS_URL=$REDIS_URL
CATALOG_SERVICE_API_KEY=$CATALOG_SERVICE_API_KEY
CACHE_TTL_SECONDS=60
CORS_ORIGINS=$WEB_URL,$DASHBOARD_URL
TRUST_PROXY=1
EOF
  optional SENTRY_DSN "${SENTRY_DSN_BACKEND:-}"
}
engine_vars() {
  cat <<EOF
LOG_LEVEL=info
PORT=8080
ENGINE_PORT=8080
DATABASE_URL=$DATABASE_URL
REDIS_URL=$REDIS_URL
STATS_CACHE_TTL_SECONDS=30
CORS_ORIGINS=$WEB_URL,$DASHBOARD_URL
TRUST_PROXY=1
EOF
  optional SENTRY_DSN "${SENTRY_DSN_BACKEND:-}"
}
# Corepack makes Vercel use the pnpm version pinned in package.json (packageManager).
web_vars() {
  cat <<EOF
ENABLE_EXPERIMENTAL_COREPACK=1
NEXT_PUBLIC_GATEWAY_URL=$GATEWAY_URL
NEXT_PUBLIC_CATALOG_URL=$CATALOG_URL
NEXT_PUBLIC_ENGINE_URL=$ENGINE_URL
NEXT_PUBLIC_SITE_URL=$WEB_URL
NEXT_PUBLIC_DASHBOARD_URL=$DASHBOARD_URL
WEB_CATALOG_URL=$CATALOG_URL
WEB_GATEWAY_URL=$GATEWAY_URL
WEB_SERVICE_KEY=$WEB_SERVICE_KEY
EOF
  optional NEXT_PUBLIC_TURNSTILE_SITE_KEY "${TURNSTILE_SITE_KEY:-}"
  optional SENTRY_DSN "${SENTRY_DSN_WEB:-}"
  optional NEXT_PUBLIC_SENTRY_DSN "${SENTRY_DSN_WEB:-}"
  sentry_build_vars
}
dashboard_vars() {
  cat <<EOF
ENABLE_EXPERIMENTAL_COREPACK=1
VITE_GATEWAY_URL=$GATEWAY_URL
VITE_CATALOG_URL=$CATALOG_URL
VITE_ENGINE_URL=$ENGINE_URL
VITE_WEB_URL=$WEB_URL
EOF
  optional VITE_SENTRY_DSN "${SENTRY_DSN_DASHBOARD:-}"
  sentry_build_vars
}

require_urls() {
  require GATEWAY_URL CATALOG_URL ENGINE_URL WEB_URL DASHBOARD_URL REDIS_URL MONGO_URL \
    SIMULATED_WEBHOOK_URL JWT_SECRET WEB_SERVICE_KEY CATALOG_SERVICE_API_KEY STRIPE_WEBHOOK_SECRET
}

# Same registrable domain for the website and the API (e.g. jayarnonsinahunon.site and
# api.jayarnonsinahunon.site) -> the refresh cookie can be SameSite=Strict. Different sites (e.g.
# *.vercel.app -> *.up.railway.app) -> SameSite=None; Partitioned (CSRF blocked by CORS allowlist).
cookie_mode() {
  local site_web site_api
  site_web=$(node -e 'console.log(new URL(process.argv[1]).hostname.split(".").slice(-2).join("."))' "$WEB_URL")
  site_api=$(node -e 'console.log(new URL(process.argv[1]).hostname.split(".").slice(-2).join("."))' "$GATEWAY_URL")
  if [ "$site_web" = "$site_api" ] && [ "$site_web" != vercel.app ] && [ "$site_web" != railway.app ]; then
    export COOKIE_SAMESITE=strict COOKIE_PARTITIONED=false
  else
    export COOKIE_SAMESITE=none COOKIE_PARTITIONED=true
  fi
  echo "cookie: SameSite=$COOKIE_SAMESITE partitioned=$COOKIE_PARTITIONED (web $site_web, api $site_api)"
}

cmd_railway_vars() {
  load
  neon_urls
  require_urls
  cookie_mode
  for svc in gateway catalog engine; do
    echo "railway: $svc"
    while IFS= read -r kv; do
      [ -n "$kv" ] || continue
      printf '%s' "${kv#*=}" |
        railway variable set "${kv%%=*}" --stdin --service "$svc" --skip-deploys > /dev/null
      echo "  set ${kv%%=*}"
    done < <("${svc}_vars")
  done
  echo "done. Deploy each service (railway redeploy --service <name>, or push to GitHub)."
}

cmd_vercel_vars() {
  load
  require_urls
  for app in web dashboard; do
    echo "vercel: apps/$app"
    while IFS= read -r kv; do
      [ -n "$kv" ] || continue
      key=${kv%%=*}
      flag=--no-sensitive
      case "$key" in WEB_SERVICE_KEY | SENTRY_AUTH_TOKEN) flag=--sensitive ;; esac
      printf '%s' "${kv#*=}" |
        vercel env add "$key" production --force "$flag" --cwd "apps/$app" > /dev/null 2>&1
      echo "  set $key"
    done < <("${app}_vars")
  done
  echo "done. Redeploy both projects so the NEXT_PUBLIC_*/VITE_* values are baked into the build."
}

cmd_urls() {
  load
  require GATEWAY_URL CATALOG_URL ENGINE_URL WEB_URL DASHBOARD_URL
  {
    echo "# Public production URLs (no secrets), used by scripts/smoke-prod.sh."
    for v in GATEWAY_URL CATALOG_URL ENGINE_URL WEB_URL DASHBOARD_URL; do echo "$v=${!v}"; done
  } > deploy/prod-urls.env
  echo "wrote deploy/prod-urls.env"
}

case "${1:-}" in
  init) cmd_init ;;
  roles) cmd_roles ;;
  migrate) cmd_migrate ;;
  seed) cmd_seed ;;
  seed-admin) cmd_seed_admin ;;
  railway-vars) cmd_railway_vars ;;
  vercel-vars) cmd_vercel_vars ;;
  urls) cmd_urls ;;
  *) sed -n '2,17p' "$0"; exit 2 ;;
esac
