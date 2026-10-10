import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  // The app role has no CREATE on the database, so the migrations journal lives in `public`.
  migrations: { schema: 'public', table: '__drizzle_migrations' },
  strict: true,
});
