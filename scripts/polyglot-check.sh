#!/usr/bin/env bash
# Polyglot benchmark check: the gateway (Express/TS), catalog (FastAPI/Python) and engine (Go)
# must return the same prime count for every n in the shared fixture, and match the fixture.
#
# Usage: scripts/polyglot-check.sh            (services on localhost:4000/8000/8080)
#        GATEWAY_URL=... CATALOG_URL=... ENGINE_URL=... scripts/polyglot-check.sh
set -euo pipefail
cd "$(dirname "$0")/.."

GATEWAY_URL="${GATEWAY_URL:-http://localhost:4000}"
CATALOG_URL="${CATALOG_URL:-http://localhost:8000}"
ENGINE_URL="${ENGINE_URL:-http://localhost:8080}"
FIXTURE=packages/contracts/fixtures/primes.json

# Node (already required by the repo) parses JSON portably; no jq dependency.
mapfile -t CASES < <(node -e '
  const f = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  for (const c of f.cases) console.log(`${c.n} ${c.count}`);
' "$FIXTURE")

field() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const v=JSON.parse(s)[process.argv[1]];console.log(v===undefined?"ERR":v)}catch{console.log("ERR")}})' "$1"; }

printf '%-8s %-8s | %-18s | %-18s | %-18s | %s\n' "n" "fixture" "gateway (ms)" "catalog (ms)" "engine (ms)" "result"
printf '%s\n' "------------------------------------------------------------------------------------------------"

failures=0
for line in "${CASES[@]}"; do
  read -r n expected <<<"$line"
  row=()
  counts=()
  for url in "$GATEWAY_URL" "$CATALOG_URL" "$ENGINE_URL"; do
    body="$(curl -sS --max-time 10 "$url/bench/primes?n=$n" || echo '{}')"
    count="$(printf '%s' "$body" | field count)"
    ms="$(printf '%s' "$body" | field durationMs)"
    counts+=("$count")
    row+=("$(printf '%-7s (%s)' "$count" "$ms")")
  done
  if [ "${counts[0]}" = "$expected" ] && [ "${counts[1]}" = "$expected" ] && [ "${counts[2]}" = "$expected" ]; then
    result="AGREE"
  else
    result="MISMATCH"
    failures=$((failures + 1))
  fi
  printf '%-8s %-8s | %-18s | %-18s | %-18s | %s\n' "$n" "$expected" "${row[0]}" "${row[1]}" "${row[2]}" "$result"
done

echo
if [ "$failures" -eq 0 ]; then
  echo "polyglot-check: all ${#CASES[@]} cases agree across gateway, catalog and engine"
else
  echo "polyglot-check: $failures case(s) disagree" >&2
  exit 1
fi
