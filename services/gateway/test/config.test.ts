import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../src/config/env.ts';

const valid = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://:p@localhost:6379',
  CORS_ORIGINS: 'http://localhost:3000, http://localhost:5173',
  JWT_SECRET: 'test-secret-that-is-at-least-32-chars-long',
  STRIPE_SECRET_KEY: 'sk_test_abc',
  STRIPE_WEBHOOK_SECRET: 'whsec_abc',
  STRIPE_SUCCESS_URL: 'http://localhost:3000/ok',
  STRIPE_CANCEL_URL: 'http://localhost:3000/cancel',
};

describe('loadConfig', () => {
  it('parses a valid environment and applies defaults', () => {
    const c = loadConfig(valid);
    expect(c.port).toBe(4000);
    expect(c.corsOrigins).toEqual(['http://localhost:3000', 'http://localhost:5173']);
    expect(c.rateLimit).toMatchObject({ windowSeconds: 60, max: 120 });
    expect(c.trustProxy).toBe(0);
  });

  it('fails fast listing every missing key', () => {
    let err: unknown;
    try {
      loadConfig({});
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ConfigError);
    const keys = (err as ConfigError).issues.map((i) => i.split(':')[0]);
    expect(keys).toEqual(expect.arrayContaining(['DATABASE_URL', 'REDIS_URL', 'CORS_ORIGINS']));
  });

  it('rejects bad values without echoing them (they may be secrets)', () => {
    const secret = 'mysql://root:SuperSecret@db';
    let message = '';
    try {
      loadConfig({ ...valid, DATABASE_URL: secret, GATEWAY_PORT: '99999' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('GATEWAY_PORT');
    expect(message).not.toContain('SuperSecret');
  });

  it('rejects an empty CORS allowlist and non-URL origins', () => {
    expect(() => loadConfig({ ...valid, CORS_ORIGINS: ' , ' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...valid, CORS_ORIGINS: '*' })).toThrow(ConfigError);
  });

  it('requires a JWT secret of at least 32 characters', () => {
    expect(() => loadConfig({ ...valid, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it('refuses the change-me placeholder secret in production only', () => {
    const placeholder = { ...valid, JWT_SECRET: 'change-me-at-least-32-random-bytes' };
    expect(() => loadConfig({ ...placeholder, NODE_ENV: 'development' })).not.toThrow();
    expect(() => loadConfig({ ...placeholder, NODE_ENV: 'production' })).toThrow(
      /JWT_SECRET: placeholder secret is not allowed in production/,
    );
  });

  it('parses the cross-site cookie settings and rejects unknown SameSite values', () => {
    const { auth } = loadConfig({ ...valid, COOKIE_SAMESITE: 'none', COOKIE_PARTITIONED: 'true' });
    expect(auth).toMatchObject({ cookieSameSite: 'none', cookiePartitioned: true });
    expect(() => loadConfig({ ...valid, COOKIE_SAMESITE: 'relaxed' })).toThrow(/COOKIE_SAMESITE/);
  });

  it('maps auth settings with defaults (15 min access, 7 day refresh, host-only cookie)', () => {
    const { auth, purge } = loadConfig(valid);
    expect(auth).toMatchObject({
      accessTtlSeconds: 900,
      refreshTtlDays: 7,
      cookieDomain: undefined,
      cookieSameSite: 'strict',
      cookiePartitioned: false,
    });
    expect(auth.loginRateLimit).toEqual({ windowSeconds: 900, max: 5 });
    expect(purge).toEqual({
      demoUserTtlHours: 24,
      intervalMinutes: 15,
      nightlyHourUtc: 18,
      paymentRetentionDays: 30,
    });
  });
});
