import * as Sentry from '@sentry/node';
import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { HttpError } from '../src/lib/errors.ts';
import { initSentry } from '../src/lib/sentry.ts';
import { errorHandler } from '../src/middleware/errors.ts';
import { requestContext } from '../src/middleware/requestContext.ts';

const events: Sentry.ErrorEvent[] = [];
const transport: Sentry.NodeOptions['transport'] = () => ({
  send: async (envelope) => {
    for (const [header, payload] of envelope[1]) {
      if ((header as { type?: string }).type === 'event') events.push(payload as Sentry.ErrorEvent);
    }
    return { statusCode: 200 };
  },
  flush: async () => true,
});

function app() {
  const a = express();
  a.use(requestContext());
  a.get('/boom', () => {
    throw new Error('kaboom');
  });
  a.get('/expected', () => {
    throw new HttpError('NOT_FOUND', 'nope');
  });
  a.use(errorHandler(pino({ level: 'silent' })));
  return a;
}

describe('Sentry error tracking', () => {
  beforeAll(() => {
    expect(
      initSentry({
        dsn: 'https://public@o0.ingest.sentry.io/0',
        environment: 'test',
        release: 'abc123',
        transport,
      }),
    ).toBe(true);
  });
  afterAll(async () => {
    await Sentry.close(1_000);
  });

  it('is off without a DSN', () => {
    expect(initSentry({ dsn: undefined, environment: 'test', release: undefined })).toBe(false);
  });

  it('reports a 500 with the request id, and no credentials', async () => {
    const res = await request(app())
      .get('/boom')
      .set('Authorization', 'Bearer secret-token')
      .set('Cookie', 'refresh=secret');
    expect(res.status).toBe(500);
    await Sentry.flush(1_000);
    const event = events.find((e) => e.exception?.values?.[0]?.value === 'kaboom');
    expect(event).toBeDefined();
    expect(event?.tags).toMatchObject({
      requestId: res.headers['x-request-id'],
      service: 'gateway',
    });
    expect(event?.release).toBe('abc123');
    const serialized = JSON.stringify(event);
    expect(serialized).not.toContain('secret-token');
    expect(serialized).not.toContain('refresh=secret');
  });

  it('does not report expected 4xx errors', async () => {
    const before = events.length;
    expect((await request(app()).get('/expected')).status).toBe(404);
    await Sentry.flush(1_000);
    expect(events.length).toBe(before);
  });
});
