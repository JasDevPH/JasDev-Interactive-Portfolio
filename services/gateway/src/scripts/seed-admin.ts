/**
 * Create or update the single admin account (the dashboard login).
 * Usage: pnpm --filter gateway seed:admin   (reads ADMIN_EMAIL / ADMIN_PASSWORD from .env)
 *
 * Admins are never purged (only role=demo users are). Re-running updates the password.
 */
import { Credentials } from '@jasdev/contracts';
import { sql } from 'drizzle-orm';

import { createDb, createPool } from '../db/client.ts';
import { users } from '../db/schema.ts';
import { hashPassword } from '../lib/password.ts';

async function main(): Promise<number> {
  const databaseUrl = process.env.DATABASE_URL;
  const parsed = Credentials.safeParse({
    email: process.env.ADMIN_EMAIL ?? '',
    password: process.env.ADMIN_PASSWORD ?? '',
  });
  if (!databaseUrl || !parsed.success) {
    console.error('DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD (>= 12 chars) are required');
    return 1;
  }
  // Same rule as the other secrets: no known placeholder password outside development.
  if (process.env.NODE_ENV === 'production' && /^change-me/i.test(parsed.data.password)) {
    console.error('ADMIN_PASSWORD is a placeholder; set a real one (make env generates one)');
    return 1;
  }
  const pool = createPool(databaseUrl);
  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const [row] = await createDb(pool)
      .insert(users)
      .values({ email: parsed.data.email, passwordHash, role: 'admin' })
      .onConflictDoUpdate({
        target: users.email,
        set: { passwordHash, role: sql`'admin'::user_role` },
      })
      .returning({ id: users.id, email: users.email });
    console.log(`admin ready: ${row?.email}`);
    return 0;
  } finally {
    await pool.end();
  }
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error('seed-admin failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
