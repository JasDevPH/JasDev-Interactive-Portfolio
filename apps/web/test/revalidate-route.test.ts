// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag }));

const { POST } = await import('@/app/api/revalidate/route');
const { keyMatches } = await import('@/lib/service-key');

const KEY = 'web-service-key-for-tests-0123456789abcdef';
const call = (key?: string) =>
  POST(
    new Request('http://localhost/api/revalidate', {
      method: 'POST',
      headers: key ? { 'X-Web-Key': key } : {},
    }),
  );

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    vi.stubEnv('WEB_SERVICE_KEY', KEY);
    revalidateTag.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('expires the catalog tag immediately for the gateway', async () => {
    const res = call(KEY);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ revalidated: true });
    expect(revalidateTag).toHaveBeenCalledWith('catalog', { expire: 0 });
  });

  it.each([undefined, 'wrong', `${KEY}x`])('401 for key %s', (key) => {
    expect(call(key).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('refuses everything when the server has no key configured', () => {
    vi.stubEnv('WEB_SERVICE_KEY', '');
    expect(call('').status).toBe(401);
    expect(keyMatches('anything', undefined)).toBe(false);
  });
});
