import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPool } from '../src/db/client.ts';
import { runMigrations } from '../src/db/migrate.ts';

const appUrl = process.env.DATABASE_URL ?? '';
const migratorUrl = process.env.MIGRATOR_DATABASE_URL ?? '';

describe('migrations and role separation', () => {
  const table = `priv_probe_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const app = createPool(appUrl);
  const migrator = createPool(migratorUrl);

  beforeAll(async () => {
    // Simulates a migration: the migrator creates a table.
    await migrator.query(`CREATE TABLE ${table} (id serial PRIMARY KEY, note text NOT NULL)`);
  });

  afterAll(async () => {
    await migrator.query(`DROP TABLE IF EXISTS ${table}`);
    await Promise.all([app.end(), migrator.end()]);
  });

  it('applies migrations as the migrator role (idempotent)', async () => {
    await runMigrations(migratorUrl);
    await runMigrations(migratorUrl);
    const { rows } = await migrator.query<{ tableowner: string }>(
      `SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = '__drizzle_migrations'`,
    );
    expect(rows[0]?.tableowner).toBe(process.env.MIGRATOR_DB_USER);
  });

  it('refuses migrations as the app role', async () => {
    await expect(runMigrations(appUrl)).rejects.toThrow();
  });

  it('lets the app role read and write migrator-created tables (parameterized)', async () => {
    const ins = await app.query<{ id: number }>(
      `INSERT INTO ${table} (note) VALUES ($1) RETURNING id`,
      ["it's parameterized; DROP TABLE x; --"],
    );
    const sel = await app.query<{ note: string }>(`SELECT note FROM ${table} WHERE id = $1`, [
      ins.rows[0]?.id,
    ]);
    expect(sel.rows[0]?.note).toBe("it's parameterized; DROP TABLE x; --");
    await app.query(`UPDATE ${table} SET note = $1 WHERE id = $2`, ['updated', ins.rows[0]?.id]);
    await app.query(`DELETE FROM ${table} WHERE id = $1`, [ins.rows[0]?.id]);
  });

  it('denies DDL to the app role', async () => {
    await expect(app.query(`DROP TABLE ${table}`)).rejects.toThrow(/must be owner/);
    await expect(app.query(`ALTER TABLE ${table} ADD COLUMN x int`)).rejects.toThrow(
      /must be owner/,
    );
    await expect(app.query(`CREATE TABLE ${table}_2 (id int)`)).rejects.toThrow(
      /permission denied for schema public/,
    );
  });
});
