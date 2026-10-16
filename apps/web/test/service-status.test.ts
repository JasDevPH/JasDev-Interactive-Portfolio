// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { checkServices } from '@/lib/service-status';

describe('checkServices', () => {
  it('times each /ready call and reports up, down and unreachable services', async () => {
    // Services are checked in a fixed order: gateway, catalog, engine.
    const answers: (() => Promise<Response>)[] = [
      async () => new Response('{}', { status: 200 }),
      async () => new Response('{}', { status: 503 }),
      async () => {
        throw new Error('ECONNREFUSED');
      },
    ];
    const urls: string[] = [];
    let call = 0;
    const fetcher = ((url: string) => {
      urls.push(url);
      return answers[call++]!();
    }) as typeof fetch;
    let t = 0;
    const now = () => (t += 10);

    const result = await checkServices(fetcher, now);

    expect(urls.every((u) => u.endsWith('/ready'))).toBe(true);
    expect(result.map((s) => [s.id, s.lang, s.ok])).toEqual([
      ['gateway', 'TypeScript', true],
      ['catalog', 'Python', false],
      ['engine', 'Go', false],
    ]);
    expect(result[0]?.ms).toBeGreaterThan(0);
    expect(result[1]?.ms).toBeGreaterThan(0); // reachable but not ready: still timed
    expect(result[2]?.ms).toBeNull(); // unreachable
  });
});
