import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { UserRole } from '@jasdev/contracts';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

export const JWT_ISSUER = 'jasdev-gateway';
export const JWT_AUDIENCE = 'jasdev';

/** Claims every access token must carry; anything else is rejected after signature checks. */
const AccessClaimsSchema = z.object({
  sub: z.uuid(),
  role: UserRole,
  fam: z.uuid(),
  jti: z.uuid(),
  iat: z.number().int(),
  exp: z.number().int(),
  iss: z.literal(JWT_ISSUER),
  // Audience value itself is enforced by jwtVerify above; here we only check its shape.
  aud: z.union([z.string(), z.array(z.string())]),
});
export type AccessClaims = z.infer<typeof AccessClaimsSchema>;

export type TokenService = {
  accessTtlSeconds: number;
  signAccess(input: { userId: string; role: UserRole; familyId: string }): Promise<string>;
  /** Verifies signature (HS256 only), issuer, audience and expiry. Throws on any failure. */
  verifyAccess(token: string): Promise<AccessClaims>;
};

export function createTokenService({
  secret,
  accessTtlSeconds,
}: {
  secret: string;
  accessTtlSeconds: number;
}): TokenService {
  const key = new TextEncoder().encode(secret);
  return {
    accessTtlSeconds,
    signAccess: ({ userId, role, familyId }) =>
      new SignJWT({ role, fam: familyId })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(userId)
        .setJti(randomUUID())
        .setIssuer(JWT_ISSUER)
        .setAudience(JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(`${accessTtlSeconds}s`)
        .sign(key),
    verifyAccess: async (token) => {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      return AccessClaimsSchema.parse(payload);
    },
  };
}

/** Opaque refresh token: 256 bits of randomness, URL-safe. Only its hash is stored. */
export function newRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
