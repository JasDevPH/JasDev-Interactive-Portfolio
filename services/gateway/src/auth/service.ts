import { randomUUID } from 'node:crypto';

import type { Credentials, User, UserRole } from '@jasdev/contracts';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';

import type { Db } from '../db/client.ts';
import { refreshTokens, users } from '../db/schema.ts';
import { HttpError } from '../lib/errors.ts';
import { hashPassword, verifyPassword } from '../lib/password.ts';
import { hashToken, newRefreshToken, type TokenService } from '../lib/tokens.ts';

/** Same message for unknown email and wrong password: no account enumeration. */
export const INVALID_CREDENTIALS = 'Invalid email or password';

export type Session = {
  accessToken: string;
  /** Raw refresh token for the cookie. Never stored or logged. */
  refreshToken: string;
  familyId: string;
};

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type UserRow = typeof users.$inferSelect;

function toUser(row: UserRow): User {
  return { id: row.id, email: row.email, role: row.role, createdAt: row.createdAt.toISOString() };
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
}

export function createAuthService({
  db,
  tokens,
  refreshTtlDays,
}: {
  db: Db;
  tokens: TokenService;
  refreshTtlDays: number;
}) {
  const refreshTtlMs = refreshTtlDays * 86_400_000;

  async function insertRefreshToken(
    tx: Db | Tx,
    userId: string,
    familyId: string,
    parentId: string | null,
  ): Promise<{ id: string; raw: string }> {
    const raw = newRefreshToken();
    const [row] = await tx
      .insert(refreshTokens)
      .values({
        userId,
        familyId,
        parentId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + refreshTtlMs),
      })
      .returning({ id: refreshTokens.id });
    if (!row) throw new Error('failed to insert refresh token');
    return { id: row.id, raw };
  }

  async function startSession(user: { id: string; role: UserRole }): Promise<Session> {
    const familyId = randomUUID();
    const { raw } = await insertRefreshToken(db, user.id, familyId, null);
    const accessToken = await tokens.signAccess({ userId: user.id, role: user.role, familyId });
    return { accessToken, refreshToken: raw, familyId };
  }

  async function revokeFamily(tx: Db | Tx, familyId: string, reason: string): Promise<number> {
    const revoked = await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return revoked.length;
  }

  return {
    async register({ email, password }: Credentials): Promise<{ user: User; session: Session }> {
      const passwordHash = await hashPassword(password);
      let row: UserRow | undefined;
      try {
        [row] = await db.insert(users).values({ email, passwordHash }).returning();
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw new HttpError('CONFLICT', 'Unable to register with these details');
        }
        throw err;
      }
      if (!row) throw new Error('failed to insert user');
      return { user: toUser(row), session: await startSession(row) };
    },

    async login({ email, password }: Credentials): Promise<Session> {
      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const ok = await verifyPassword(row?.passwordHash ?? null, password);
      if (!row || !ok) throw new HttpError('UNAUTHORIZED', INVALID_CREDENTIALS);
      return startSession(row);
    },

    /**
     * Rotate a refresh token. The presented token is locked (SELECT ... FOR UPDATE), revoked
     * and replaced by a child in the same family. Presenting a token that was already revoked
     * means it was copied: the whole family is revoked (committed) and the call fails.
     */
    async refresh(rawToken: string): Promise<Session> {
      const outcome = await db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(refreshTokens)
          .where(eq(refreshTokens.tokenHash, hashToken(rawToken)))
          .for('update');
        if (!current) return { kind: 'invalid' as const };

        if (current.revokedAt) {
          await revokeFamily(tx, current.familyId, 'reuse_detected');
          return { kind: 'reuse' as const };
        }
        if (current.expiresAt.getTime() <= Date.now()) return { kind: 'expired' as const };

        const [user] = await tx.select().from(users).where(eq(users.id, current.userId)).limit(1);
        if (!user) return { kind: 'invalid' as const };

        const child = await insertRefreshToken(tx, user.id, current.familyId, current.id);
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date(), revokedReason: 'rotated', replacedBy: child.id })
          .where(eq(refreshTokens.id, current.id));
        return { kind: 'ok' as const, user, familyId: current.familyId, raw: child.raw };
      });

      switch (outcome.kind) {
        case 'reuse':
          throw new HttpError('UNAUTHORIZED', 'Refresh token reuse detected; session revoked');
        case 'expired':
          throw new HttpError('UNAUTHORIZED', 'Refresh token expired');
        case 'invalid':
          throw new HttpError('UNAUTHORIZED', 'Invalid refresh token');
        case 'ok': {
          const accessToken = await tokens.signAccess({
            userId: outcome.user.id,
            role: outcome.user.role,
            familyId: outcome.familyId,
          });
          return { accessToken, refreshToken: outcome.raw, familyId: outcome.familyId };
        }
      }
    },

    /** Revoke the whole family of the presented token. Unknown tokens are a no-op. */
    async logout(rawToken: string): Promise<void> {
      const [row] = await db
        .select({ familyId: refreshTokens.familyId })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(rawToken)))
        .limit(1);
      if (row) await revokeFamily(db, row.familyId, 'logout');
    },

    /** A family is active while it holds an unrevoked, unexpired token. */
    async isFamilyActive(familyId: string): Promise<boolean> {
      const [row] = await db
        .select({ one: sql<number>`1` })
        .from(refreshTokens)
        .where(
          and(
            eq(refreshTokens.familyId, familyId),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, sql`now()`),
          ),
        )
        .limit(1);
      return Boolean(row);
    },

    async getUser(userId: string): Promise<User | undefined> {
      const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      return row ? toUser(row) : undefined;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
