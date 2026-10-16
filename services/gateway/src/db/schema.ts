// Drizzle table definitions. `pnpm db:generate` turns changes into SQL migrations in ./drizzle,
// which the migrator role applies (the runtime app role has DML rights only).
import { sql } from 'drizzle-orm';
import { index, integer, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['demo', 'admin']);

export const users = pgTable('users', {
  id: uuid('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  /** Always stored trimmed + lower-cased (normalized by the Credentials schema). */
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull().default('demo'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Rotating refresh tokens. Only a SHA-256 hash of each token is stored. Every login starts a
 * new family; each refresh revokes the presented token and issues its child in the same family.
 * Presenting an already-revoked token is treated as theft and revokes the whole family.
 */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    parentId: uuid('parent_id'),
    replacedBy: uuid('replaced_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedReason: text('revoked_reason'),
  },
  (t) => [
    index('refresh_tokens_family_idx').on(t.familyId),
    index('refresh_tokens_user_idx').on(t.userId),
  ],
);

export const orderStatus = pgEnum('order_status', ['pending', 'paid', 'failed']);

/**
 * One row per Checkout Session. Amounts always come from the server-side tier table, never
 * from the client. The id is derived from the client's Idempotency-Key, so retries map to
 * the same order and the same Stripe session.
 */
export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey(),
    tier: text('tier').notNull(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull(),
    status: orderStatus('status').notNull().default('pending'),
    stripeSessionId: text('stripe_session_id').notNull().unique(),
    stripePaymentIntentId: text('stripe_payment_intent_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('orders_status_created_idx').on(t.status, t.createdAt)],
);

/**
 * Every verified webhook event, keyed by Stripe's event id. Inserting with ON CONFLICT DO
 * NOTHING makes processing idempotent: a duplicate delivery inserts nothing and is skipped.
 * Only metadata is stored (no raw payload), so no customer PII is retained.
 */
export const stripeEvents = pgTable(
  'stripe_events',
  {
    id: text('id').primaryKey(),
    type: text('type').notNull(),
    stripeSessionId: text('stripe_session_id'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('stripe_events_session_idx').on(t.stripeSessionId, t.receivedAt)],
);

/**
 * Contact form submissions. The sender IP is stored only as a salted hash (abuse tracing
 * without keeping raw IPs). Purged after 90 days.
 */
export const contactMessages = pgTable(
  'contact_messages',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    /** project | job | other (contract ContactTopic). Old rows default to other. */
    topic: text('topic').notNull().default('other'),
    name: text('name').notNull(),
    email: text('email').notNull(),
    message: text('message').notNull(),
    ipHash: text('ip_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('contact_messages_created_idx').on(t.createdAt),
    // The dashboard inbox shows earlier contact-form messages from a conversation's address.
    index('contact_messages_email_idx').on(sql`lower(${t.email})`),
  ],
);
