#!/usr/bin/env bash
# Wait for the local infra containers to be healthy, then ping each datastore and
# verify the Postgres app role is least-privilege. Exits non-zero on any failure.
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE_FILE=infra/docker-compose.yml
ENV_ARGS=()
[ -f .env ] && ENV_ARGS=(--env-file .env)
compose() { docker compose -f "$COMPOSE_FILE" "${ENV_ARGS[@]}" "$@"; }

SERVICES=(postgres mongo redis)
TIMEOUT="${CHECK_INFRA_TIMEOUT:-90}"
failures=0

pass() { printf '  \033[32mPASS\033[0m %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n' "$1"; failures=$((failures + 1)); }

echo "==> Waiting up to ${TIMEOUT}s for containers to be healthy"
deadline=$((SECONDS + TIMEOUT))
for svc in "${SERVICES[@]}"; do
  while :; do
    cid="$(compose ps -q "$svc" 2>/dev/null || true)"
    status="missing"
    [ -n "$cid" ] && status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$cid")"
    if [ "$status" = "healthy" ]; then
      pass "$svc is healthy"
      break
    fi
    if [ "$SECONDS" -ge "$deadline" ]; then
      fail "$svc not healthy (status: $status) — is the stack up? try: make up"
      echo "Aborting: infrastructure not ready." >&2
      exit 1
    fi
    sleep 2
  done
done

echo "==> Pinging datastores"
if out="$(compose exec -T postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' 2>&1)"; then
  pass "postgres pg_isready: $out"
else
  fail "postgres pg_isready: $out"
fi

out="$(compose exec -T mongo mongosh --quiet --eval 'db.adminCommand({ ping: 1 }).ok' 2>&1 || true)"
if [ "$(printf '%s' "$out" | tr -d '[:space:]')" = "1" ]; then
  pass "mongo ping: ok=1"
else
  fail "mongo ping: $out"
fi

out="$(compose exec -T redis redis-cli PING 2>&1 || true)"
if [ "$(printf '%s' "$out" | tr -d '[:space:]')" = "PONG" ]; then
  pass "redis PING -> PONG (auth via REDISCLI_AUTH)"
else
  fail "redis PING: $out"
fi

out="$(compose exec -T -e REDISCLI_AUTH= redis redis-cli PING 2>&1 || true)"
if printf '%s' "$out" | grep -q NOAUTH; then
  pass "redis rejects unauthenticated clients (NOAUTH)"
else
  fail "redis accepted an unauthenticated PING: $out"
fi

echo "==> Verifying Postgres app role (least privilege)"
# Connect over TCP inside the container so scram-sha-256 password auth is exercised.
app_psql='PGPASSWORD="$APP_DB_PASSWORD" psql -h 127.0.0.1 -U "$APP_DB_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tA'

if out="$(compose exec -T postgres sh -c "$app_psql -c 'select current_user'" 2>&1)"; then
  pass "app role connects as: $(printf '%s' "$out" | tr -d '[:space:]')"
else
  fail "app role cannot connect: $out"
fi

out="$(compose exec -T postgres sh -c "$app_psql -c 'select rolsuper, rolcreatedb, rolcreaterole from pg_roles where rolname = current_user'" 2>&1 || true)"
if [ "$(printf '%s' "$out" | tr -d '[:space:]')" = "f|f|f" ]; then
  pass "app role flags: superuser=f createdb=f createrole=f"
else
  fail "unexpected app role flags: $out"
fi

if out="$(compose exec -T postgres sh -c "$app_psql -c 'CREATE DATABASE should_not_exist'" 2>&1)"; then
  fail "app role was able to CREATE DATABASE (output: $out)"
else
  if printf '%s' "$out" | grep -q 'permission denied to create database'; then
    pass "app role CREATE DATABASE denied: $(printf '%s' "$out" | grep -o 'permission denied to create database')"
  else
    fail "CREATE DATABASE failed for an unexpected reason: $out"
  fi
fi

echo
if [ "$failures" -eq 0 ]; then
  echo "check-infra: all checks passed"
else
  echo "check-infra: $failures check(s) failed" >&2
  exit 1
fi
