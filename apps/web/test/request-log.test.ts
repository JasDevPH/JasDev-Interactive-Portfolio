import { afterEach, describe, expect, it, vi } from 'vitest';

import { labFetch, toEntry } from '@/lib/lab/request-log';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response | Error) {
  const fn = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('labFetch', () => {
  it('records status, latency, the console headers only, and parsed JSON', async () => {
    stubFetch(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-request-id': 'abc',
          'ratelimit-remaining': '7',
          'x-cache': 'HIT',
          'set-cookie': 'secret=1',
        },
      }),
    );
    let t = 100;
    const res = await labFetch('GET', 'http://svc/x', {}, () => (t += 25));
    expect(res).toMatchObject({
      method: 'GET',
      url: 'http://svc/x',
      status: 200,
      ok: true,
      body: { ok: true },
    });
    expect(res.ms).toBe(25);
    expect(res.headers).toEqual({
      'x-request-id': 'abc',
      'ratelimit-remaining': '7',
      'x-cache': 'HIT',
    });
  });

  it('passes method and init through and never caches', async () => {
    const fn = stubFetch(new Response(null, { status: 204 }));
    await labFetch('POST', 'http://svc/y', { credentials: 'include', body: '{}' });
    expect(fn).toHaveBeenCalledWith('http://svc/y', {
      credentials: 'include',
      body: '{}',
      method: 'POST',
      cache: 'no-store',
    });
  });

  it('keeps non-JSON bodies as text and reports error statuses', async () => {
    stubFetch(new Response('rate limited', { status: 429 }));
    const res = await labFetch('GET', 'http://svc/z');
    expect(res.status).toBe(429);
    expect(res.ok).toBe(false);
    expect(res.body).toBe('rate limited');
  });

  it('turns network/CORS failures into status 0 with the error message', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    const res = await labFetch('GET', 'http://down/');
    expect(res).toMatchObject({ status: 0, ok: false, error: 'Failed to fetch', body: null });
  });

  it('gives each logged entry a unique id', async () => {
    stubFetch(new Response('{}', { status: 200 }));
    const res = await labFetch('GET', 'http://svc/');
    const a = toEntry(res);
    const b = toEntry(res);
    expect(a.id).not.toBe(b.id);
  });
});
