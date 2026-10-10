#!/usr/bin/env bash
# CI only: apply the same first-boot setup compose does (infra/*/init) to GitHub Actions service
# containers. Service containers start before the checkout, so they cannot mount
# docker-entrypoint-initdb.d, and they cannot take a command (so Redis gets its password here).
#
# Usage: PG_CONTAINER=<id> MONGO_CONTAINER=<id> REDIS_CONTAINER=<id> REDIS_PASSWORD=... \
#        bash scripts/ci-init-services.sh
set -euo pipefail
: "${PG_CONTAINER:?}" "${MONGO_CONTAINER:?}" "${REDIS_CONTAINER:?}" "${REDIS_PASSWORD:?}"

for f in infra/postgres/init/*.sql; do
  echo "postgres: $f"
  docker cp "$f" "$PG_CONTAINER:/tmp/init.sql"
  # psql reads the role names and passwords from the container env (\getenv).
  docker exec "$PG_CONTAINER" sh -c \
    'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /tmp/init.sql'
done

for f in infra/mongo/init/*.js; do
  echo "mongo: $f"
  docker cp "$f" "$MONGO_CONTAINER:/tmp/init.js"
  docker exec "$MONGO_CONTAINER" sh -c \
    'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --file /tmp/init.js'
done

echo "redis: requirepass"
# The password goes through the container env, never onto the docker command line.
export PW="$REDIS_PASSWORD" REDISCLI_AUTH="$REDIS_PASSWORD"
docker exec -e PW "$REDIS_CONTAINER" sh -c 'redis-cli CONFIG SET requirepass "$PW" > /dev/null'
docker exec -e REDISCLI_AUTH "$REDIS_CONTAINER" redis-cli ping
