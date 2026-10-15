#!/usr/bin/env node
// Deletes every catalog project that is not in services/catalog/seed/projects.json (the seed
// only upserts, it never removes). Uses the catalog's service-key DELETE endpoint.
//
//   CATALOG_URL=http://localhost:8000 CATALOG_SERVICE_API_KEY=... node scripts/prune-catalog.mjs [--dry-run]
import { readFileSync } from 'node:fs';

const base = (process.env.CATALOG_URL ?? 'http://localhost:8000').replace(/\/+$/, '');
const key = process.env.CATALOG_SERVICE_API_KEY;
if (!key) throw new Error('CATALOG_SERVICE_API_KEY is required');
const dryRun = process.argv.includes('--dry-run');

const keep = new Set(
  JSON.parse(
    readFileSync(new URL('../services/catalog/seed/projects.json', import.meta.url), 'utf8'),
  ).map((p) => p.slug),
);

const slugs = [];
for (let cursor = null, page = 0; page < 20; page++) {
  const qs = cursor ? `limit=50&cursor=${encodeURIComponent(cursor)}` : 'limit=50';
  const res = await fetch(`${base}/projects?${qs}`);
  if (!res.ok) throw new Error(`list failed: HTTP ${res.status}`);
  const body = await res.json();
  slugs.push(...body.items.map((p) => p.slug));
  cursor = body.nextCursor;
  if (!cursor) break;
}

const remove = slugs.filter((s) => !keep.has(s));
console.log(
  `${base}: ${slugs.length} projects, keeping ${slugs.length - remove.length}, removing ${remove.length}`,
);
for (const slug of remove) {
  if (dryRun) {
    console.log(`  would delete ${slug}`);
    continue;
  }
  const res = await fetch(`${base}/projects/${slug}`, {
    method: 'DELETE',
    headers: { 'X-Service-Key': key },
  });
  console.log(`  delete ${slug}: HTTP ${res.status}`);
  if (res.status !== 204 && res.status !== 404) process.exitCode = 1;
}
