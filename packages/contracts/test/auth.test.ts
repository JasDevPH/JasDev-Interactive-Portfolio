import { describe, expect, it } from 'vitest';

import { AuthTokens, Credentials, SecurityInspection, User } from '../src/index.ts';

describe('Credentials', () => {
  it('normalizes the email (trim + lower-case)', () => {
    expect(Credentials.parse({ email: '  Jay@Example.COM ', password: 'correct-horse-1' })).toEqual(
      {
        email: 'jay@example.com',
        password: 'correct-horse-1',
      },
    );
  });

  it.each([
    ['short password', { email: 'a@b.co', password: 'short' }],
    ['huge password', { email: 'a@b.co', password: 'x'.repeat(129) }],
    ['bad email', { email: 'not-an-email', password: 'correct-horse-1' }],
    ['missing password', { email: 'a@b.co' }],
    [
      'extra field (role escalation)',
      { email: 'a@b.co', password: 'correct-horse-1', role: 'admin' },
    ],
  ])('rejects %s', (_label, body) => {
    expect(Credentials.safeParse(body).success).toBe(false);
  });
});

describe('AuthTokens / User / SecurityInspection', () => {
  it('accepts valid bodies', () => {
    expect(
      AuthTokens.safeParse({ accessToken: 'x.y.z', tokenType: 'Bearer', expiresIn: 900 }).success,
    ).toBe(true);
    expect(
      User.safeParse({
        id: '3f2b8c1e-4d5a-4f6b-9c7d-8e9f0a1b2c3d',
        email: 'a@b.co',
        role: 'demo',
        createdAt: '2026-10-10T00:00:00.000Z',
      }).success,
    ).toBe(true);
    expect(
      SecurityInspection.safeParse({
        claims: { sub: 'u', exp: 1 },
        expiresAt: '2026-10-10T00:15:00.000Z',
        secondsRemaining: 899,
        familyId: '3f2b8c1e-4d5a-4f6b-9c7d-8e9f0a1b2c3d',
        securityHeaders: { 'strict-transport-security': true },
      }).success,
    ).toBe(true);
  });

  it('rejects a non-Bearer token type, an unknown role and leaked fields', () => {
    expect(
      AuthTokens.safeParse({ accessToken: 'x', tokenType: 'Basic', expiresIn: 900 }).success,
    ).toBe(false);
    expect(
      User.safeParse({
        id: '3f2b8c1e-4d5a-4f6b-9c7d-8e9f0a1b2c3d',
        email: 'a@b.co',
        role: 'root',
        createdAt: '2026-10-10T00:00:00.000Z',
      }).success,
    ).toBe(false);
    expect(
      User.safeParse({
        id: '3f2b8c1e-4d5a-4f6b-9c7d-8e9f0a1b2c3d',
        email: 'a@b.co',
        role: 'demo',
        createdAt: '2026-10-10T00:00:00.000Z',
        passwordHash: '$argon2id$...',
      }).success,
    ).toBe(false);
  });
});
