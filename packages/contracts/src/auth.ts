import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** Body of `POST /auth/register` and `POST /auth/login`. Email is trimmed and lower-cased. */
export const Credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});
export type Credentials = z.output<typeof Credentials>;

export const AuthTokens = z.strictObject({
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  /** Access-token lifetime in seconds. */
  expiresIn: z.number().int().positive(),
});
export type AuthTokens = z.infer<typeof AuthTokens>;

export const UserRole = z.enum(['demo', 'admin']);
export type UserRole = z.infer<typeof UserRole>;

export const User = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  role: UserRole,
  createdAt: z.iso.datetime(),
});
export type User = z.infer<typeof User>;

/** `GET /lab/security/inspect`: data the Lab visualizes. */
export const SecurityInspection = z.strictObject({
  claims: z.record(z.string(), z.unknown()),
  expiresAt: z.iso.datetime(),
  secondsRemaining: z.number().int(),
  familyId: z.uuid(),
  securityHeaders: z.record(z.string(), z.boolean()),
});
export type SecurityInspection = z.infer<typeof SecurityInspection>;
