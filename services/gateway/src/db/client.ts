import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import * as schema from './schema.ts';

export type Db = NodePgDatabase<typeof schema>;

export function createPool(databaseUrl: string): pg.Pool {
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    // Bound every statement so a stuck query can't pin a connection forever.
    statement_timeout: 10_000,
    application_name: 'gateway',
  });
}

export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema });
}
