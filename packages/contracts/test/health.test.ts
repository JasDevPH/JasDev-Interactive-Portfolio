import { describe, expect, it } from 'vitest';

import { HealthStatus, ReadyStatus } from '../src/index.ts';

describe('HealthStatus', () => {
  it('accepts ok for a known service', () => {
    expect(HealthStatus.safeParse({ status: 'ok', service: 'gateway' }).success).toBe(true);
  });

  it('rejects other statuses and unknown services', () => {
    expect(HealthStatus.safeParse({ status: 'down', service: 'gateway' }).success).toBe(false);
    expect(HealthStatus.safeParse({ status: 'ok', service: 'web' }).success).toBe(false);
  });
});

describe('ReadyStatus', () => {
  it('accepts ready and unavailable bodies', () => {
    expect(
      ReadyStatus.safeParse({
        status: 'ok',
        service: 'gateway',
        checks: { postgres: 'ok', redis: 'ok' },
      }).success,
    ).toBe(true);
    expect(
      ReadyStatus.safeParse({
        status: 'unavailable',
        service: 'catalog',
        checks: { mongo: 'ok', redis: 'fail' },
      }).success,
    ).toBe(true);
  });

  it('rejects unknown check values and missing checks', () => {
    expect(
      ReadyStatus.safeParse({ status: 'ok', service: 'engine', checks: { postgres: 'slow' } })
        .success,
    ).toBe(false);
    expect(ReadyStatus.safeParse({ status: 'ok', service: 'engine' }).success).toBe(false);
  });
});
