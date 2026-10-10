import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  // The journal lives in the `drizzle` schema (created by the migrator role), which the
  // runtime app role cannot even see, so it can never tamper with migration history.
  migrations: { schema: 'drizzle', table: '__drizzle_migrations' },
  strict: true,
});
