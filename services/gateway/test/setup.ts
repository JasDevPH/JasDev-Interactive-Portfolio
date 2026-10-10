import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Tests run against the real compose Postgres/Redis using the repo's .env.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
process.env.NODE_ENV = 'test';
