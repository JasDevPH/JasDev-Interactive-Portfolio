import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../src/config/env.ts';

const valid = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://:p@localhost:6379',
  CORS_ORIGINS: 'http://localhost:3000, http://localhost:5173',
};

describe('loadConfig', () => {
  it('parses a valid environment and applies defaults', () => {
    const c = loadConfig(valid);
    expect(c.port).toBe(4000);
    expect(c.corsOrigins).toEqual(['http://localhost:3000', 'http://localhost:5173']);
    expect(c.rateLimit).toMatchObject({ windowSeconds: 60, max: 20 });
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
});
