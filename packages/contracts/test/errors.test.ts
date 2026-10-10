import { describe, expect, it } from 'vitest';

import { ApiError, ERROR_CODES, ERROR_STATUS } from '../src/index.ts';

describe('ApiError', () => {
  it('accepts the standard error shape', () => {
    const body = {
      error: { code: 'RATE_LIMITED', message: 'Too many requests', requestId: 'req_123' },
    };
    expect(ApiError.parse(body)).toEqual(body);
  });

  it.each([
    ['missing requestId', { error: { code: 'NOT_FOUND', message: 'nope' } }],
    ['unknown code', { error: { code: 'TEAPOT', message: 'x', requestId: 'r' } }],
    ['empty message', { error: { code: 'NOT_FOUND', message: '', requestId: 'r' } }],
    ['flat shape', { code: 'NOT_FOUND', message: 'x', requestId: 'r' }],
    [
      'extra fields (no stack traces leak)',
      { error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r', stack: 'at ...' } },
    ],
  ])('rejects %s', (_label, body) => {
    expect(ApiError.safeParse(body).success).toBe(false);
  });

  it('maps every error code to an HTTP status', () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
    expect(ERROR_STATUS.RATE_LIMITED).toBe(429);
    expect(ERROR_STATUS.VALIDATION_ERROR).toBe(400);
  });
});
