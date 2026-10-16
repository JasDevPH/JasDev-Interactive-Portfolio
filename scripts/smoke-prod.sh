#!/usr/bin/env bash
# Checks use `cond && report ok ... || report fail ...`; report always returns 0, so that is safe.
# shellcheck disable=SC2015,SC1091
# Production smoke test. Hits every service's /health and /ready, /bench/primes on all three
# (they must agree), the catalog's /projects, both frontends, and the CORS allowlist.
# Exits non-zero if any check fails.
#
# Usage:
#   GATEWAY_URL=https://... CATALOG_URL=https://... ENGINE_URL=https://... \
#   WEB_URL=https://... DASHBOARD_URL=https://... scripts/smoke-prod.sh
# SMOKE_ALLOW_HTTP=1 allows http:// URLs for a local dry run against `make full`.
# or put those five lines in deploy/prod-urls.env (public URLs only, no secrets) and run it bare.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

[ -f deploy/prod-urls.env ] && set -a && . deploy/prod-urls.env && set +a
for v in GATEWAY_URL CATALOG_URL ENGINE_URL WEB_URL DASHBOARD_URL; do
  [ -n "${!v:-}" ] || { echo "missing $v (see the header of this script)"; exit 2; }
  [ -n "${SMOKE_ALLOW_HTTP:-}" ] || [ "${!v#https://}" != "${!v}" ] || { echo "$v must be https:// in production: ${!v}"; exit 2; }
done
# Extra curl options, e.g. SMOKE_CURL_OPTS="--doh-url https://dns.google/dns-query" to test
# through public DNS while the local resolver still caches an old answer.
read -r -a CURL_EXTRA <<<"${SMOKE_CURL_OPTS:-}"
N=100000
EXPECTED_PRIMES=9592

pass=0
fail=0
report() { # status label detail
  if [ "$1" = ok ]; then pass=$((pass + 1)); printf '  \033[32mPASS\033[0m  %-44s %s\n' "$2" "$3"
  else fail=$((fail + 1)); printf '  \033[31mFAIL\033[0m  %-44s %s\n' "$2" "$3"; fi
}

# fetch URL [curl args...] -> sets STATUS, TIME_MS, BODY, HEADERS
fetch() {
  local url=$1; shift
  local hdr body
  hdr=$(mktemp) body=$(mktemp)
  local out
  out=$(curl -sS -o "$body" -D "$hdr" -w '%{http_code} %{time_total}' --max-time 30 "${CURL_EXTRA[@]}" "$@" "$url" 2>/dev/null) || true
  STATUS=${out%% *}
  TIME_MS=$(awk -v t="${out##* }" 'BEGIN { printf "%d", t * 1000 }' 2>/dev/null || echo "?")
  BODY=$(cat "$body")
  HEADERS=$(tr -d '\r' < "$hdr")
  rm -f "$hdr" "$body"
}

# json FIELD <<< "$BODY": prints a top-level field (node is already required by the repo).
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const v=JSON.parse(s);const r=process.argv[1].split(".").reduce((o,k)=>o?.[k],v);console.log(typeof r==="object"?JSON.stringify(r):r)}catch{console.log("")}})' "$1"; }

echo "Services"
declare -A COUNT
for svc in gateway catalog engine; do
  var="$(echo "$svc" | tr '[:lower:]' '[:upper:]')_URL"
  base=${!var%/}

  fetch "$base/health"
  [ "$STATUS" = 200 ] && [ "$(json status <<<"$BODY")" = ok ] \
    && report ok "$svc /health" "200 ${TIME_MS}ms" || report fail "$svc /health" "HTTP $STATUS $BODY"

  fetch "$base/ready"
  checks=$(json checks <<<"$BODY")
  [ "$STATUS" = 200 ] && [ "$(json status <<<"$BODY")" = ok ] \
    && report ok "$svc /ready" "200 ${TIME_MS}ms $checks" || report fail "$svc /ready" "HTTP $STATUS $BODY"

  fetch "$base/bench/primes?n=$N"
  COUNT[$svc]=$(json count <<<"$BODY")
  [ "$STATUS" = 200 ] && [ "${COUNT[$svc]}" = "$EXPECTED_PRIMES" ] \
    && report ok "$svc /bench/primes?n=$N" "count=${COUNT[$svc]} server=$(json durationMs <<<"$BODY")ms" \
    || report fail "$svc /bench/primes?n=$N" "HTTP $STATUS count=${COUNT[$svc]:-?} (want $EXPECTED_PRIMES)"
done
[ "${COUNT[gateway]}" = "${COUNT[catalog]}" ] && [ "${COUNT[catalog]}" = "${COUNT[engine]}" ] \
  && report ok "polyglot agreement" "all three return ${COUNT[gateway]}" \
  || report fail "polyglot agreement" "gateway=${COUNT[gateway]} catalog=${COUNT[catalog]} engine=${COUNT[engine]}"

fetch "${CATALOG_URL%/}/projects?limit=50"
items=$(json items <<<"$BODY" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).length)}catch{console.log(0)}})')
[ "$STATUS" = 200 ] && [ "${items:-0}" -gt 0 ] \
  && report ok "catalog /projects" "$items projects, X-Cache=$(grep -i '^x-cache:' <<<"$HEADERS" | cut -d' ' -f2)" \
  || report fail "catalog /projects" "HTTP $STATUS items=$items"

echo "Security"
fetch "${GATEWAY_URL%/}/auth/refresh" -X OPTIONS -H "Origin: ${WEB_URL%/}" -H 'Access-Control-Request-Method: POST'
allow=$(grep -i '^access-control-allow-origin:' <<<"$HEADERS" | cut -d' ' -f2)
[ "$allow" = "${WEB_URL%/}" ] && report ok "CORS allows the website" "$allow" \
  || report fail "CORS allows the website" "got '${allow:-none}' (check CORS_ORIGINS)"

fetch "${GATEWAY_URL%/}/health" -H 'Origin: https://evil.example'
[ "$STATUS" = 403 ] && report ok "CORS refuses other origins" "403" \
  || report fail "CORS refuses other origins" "HTTP $STATUS"

grep -qi '^strict-transport-security:' <<<"$(fetch "${GATEWAY_URL%/}/health"; echo "$HEADERS")" \
  && report ok "gateway sends HSTS" "" || report fail "gateway sends HSTS" "missing"

echo "Frontends"
fetch "${WEB_URL%/}/"
[ "$STATUS" = 200 ] && report ok "website /" "200 ${TIME_MS}ms" || report fail "website /" "HTTP $STATUS"
fetch "${WEB_URL%/}/projects"
title=$(json 'items.0.title' <<<"$(curl -s --max-time 30 "${CURL_EXTRA[@]}" "${CATALOG_URL%/}/projects?limit=1")")
[ "$STATUS" = 200 ] && grep -qF "$title" <<<"$BODY" \
  && report ok "website /projects shows the catalog" "found \"$title\"" \
  || report fail "website /projects shows the catalog" "HTTP $STATUS, \"$title\" not found"
fetch "${WEB_URL%/}/lab"
[ "$STATUS" = 200 ] && report ok "website /lab" "200 ${TIME_MS}ms" || report fail "website /lab" "HTTP $STATUS"

fetch "${DASHBOARD_URL%/}/orders"
[ "$STATUS" = 200 ] && grep -q 'id="root"' <<<"$BODY" \
  && report ok "dashboard deep link (SPA fallback)" "200 ${TIME_MS}ms" \
  || report fail "dashboard deep link (SPA fallback)" "HTTP $STATUS"
grep -qi '^content-security-policy:' <<<"$HEADERS" \
  && report ok "dashboard sends a CSP" "" || report fail "dashboard sends a CSP" "missing"

echo
echo "Result: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
