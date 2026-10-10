# ADR 0004: Catalog service uses PyMongo's async API instead of Motor

- **Status:** Accepted
- **Date:** 2026-10-10

## Context

The build plan specified **Motor** as the catalog service's async MongoDB driver. MongoDB has
since deprecated Motor in favour of the async API built into PyMongo (`AsyncMongoClient`, GA
since PyMongo 4.13). Motor is in end-of-life maintenance: no new features, fixes only for a
limited period. Its latest release (3.7.1) predates this project.

## Decision

Use **`pymongo==4.18.3`** with `AsyncMongoClient` (`tz_aware=True`, UTC). The code keeps the same
async/await style the plan intended. Only the import changes.

Related catalog decisions:

- **Least privilege:** the service connects as `catalog_app` (readWrite on `catalog`, plus
  `catalog_test` locally). It doesn't use the root user. `check-infra.sh` verifies the user can't see
  system databases or read `admin`.
- **Cache-aside with generation keys:** cache keys embed a counter. Admin writes `INCR` it, which
  invalidates every cached list and detail at once without scanning keys. A Redis outage only
  disables caching (`X-Cache: MISS`); reads keep working.
- **Strict query parsing:** unknown or repeated query parameters return 400, matching the zod
  contracts and the Express gateway, so all three services behave identically.
- **Timestamps are truncated to milliseconds** before storing, because that's MongoDB's precision.
  Without it, a write's response could differ from later reads of the same document.

## Consequences

- No dependency on an end-of-life driver. This follows MongoDB's documented migration path.
- The extra `catalog_test` grant exists only in the local init script. Production (Atlas in
  Phase 12) gets a user scoped to the production database only.
