#!/usr/bin/env node
// Applies the build/deploy settings of the three Railway services (gateway, catalog, engine)
// through Railway's public GraphQL API. Railway deprecated railway.toml (config as code), and
// the CLI cannot set these fields, so this script is the source of truth. Idempotent.
//
// Usage: railway login && railway link   (once), then: node scripts/railway-setup.mjs
// Auth: the Railway CLI's login token from ~/.railway/config.json (read locally, never printed).
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const REGION = 'asia-southeast1-eqsg3a'; // Singapore, next to Neon/Atlas/Upstash
const SERVICES = {
  gateway: { rootDirectory: '/', dockerfilePath: 'services/gateway/Dockerfile' },
  catalog: { rootDirectory: '/services/catalog', dockerfilePath: 'Dockerfile' },
  engine: { rootDirectory: '/services/engine', dockerfilePath: 'Dockerfile' },
};
const COMMON = {
  healthcheckPath: '/ready', // a deploy only goes live once its dependencies answer
  healthcheckTimeout: 120,
  restartPolicyType: 'ON_FAILURE',
  restartPolicyMaxRetries: 5,
  multiRegionConfig: { [REGION]: { numReplicas: 1 } },
};

const cfg = JSON.parse(readFileSync(`${homedir()}/.railway/config.json`, 'utf8'));
const token = cfg.user?.accessToken || cfg.user?.token;
if (!token) throw new Error('run `railway login` first');

async function gql(query, variables) {
  const res = await fetch('https://backboard.railway.com/graphql/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (body.errors) throw new Error(JSON.stringify(body.errors));
  return body.data;
}

// `railway status --json` gives the linked project, its environments and services.
const status = JSON.parse(execSync('railway status --json', { encoding: 'utf8' }));
const env = status.environments.edges.find((e) => e.node.name === 'production')?.node;
if (!env) throw new Error('no "production" environment in the linked project');
const byName = Object.fromEntries(status.services.edges.map((e) => [e.node.name, e.node.id]));

for (const [name, settings] of Object.entries(SERVICES)) {
  const serviceId = byName[name];
  if (!serviceId) throw new Error(`service "${name}" not found (create it from the GitHub repo)`);
  await gql(
    'mutation($s:String!,$e:String!,$i:ServiceInstanceUpdateInput!){ serviceInstanceUpdate(serviceId:$s, environmentId:$e, input:$i) }',
    { s: serviceId, e: env.id, i: { ...COMMON, ...settings } },
  );
  console.log(
    `${name}: root ${settings.rootDirectory}, ${settings.dockerfilePath}, /ready, ${REGION}`,
  );
}
