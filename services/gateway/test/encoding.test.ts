import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { rejectBrotliBodies } from '../src/middleware/encoding.ts';

// No database needed: the middleware on its own, in front of a parser like the app's.
const app = express()
  .use(rejectBrotliBodies)
  .use(express.json())
  .post('/echo', (req, res) => res.json(req.body))
  .use(((err, _req, res, _next) =>
    res.status(err.status ?? 500).json({ code: err.code })) as express.ErrorRequestHandler);

describe('rejectBrotliBodies (CVE-2026-111497)', () => {
  it.each(['br', 'gzip, br', ' BR '])('rejects Content-Encoding %j', async (encoding) => {
    const res = await request(app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', encoding)
      .send(Buffer.from([0x0b, 0x02, 0x80]));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ code: 'BAD_REQUEST' });
  });

  it('lets plain JSON through to the parser', async () => {
    const res = await request(app).post('/echo').send({ ok: true });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
