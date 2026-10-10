/**
 * Instrumented fetch for the Lab: every call is recorded (method, URL, status, latency, key
 * headers, parsed body) so the RequestConsole can show exactly what went over the wire.
 */

/** Headers worth showing; everything else is noise for the demos. */
export const CONSOLE_HEADERS = [
  'x-request-id',
  'x-response-time',
  'x-service',
  'x-cache',
  'ratelimit-limit',
  'ratelimit-remaining',
  'ratelimit-reset',
  'retry-after',
] as const;

export type LogEntry = {
  id: number;
  method: string;
  url: string;
  /** HTTP status, or 0 when the request never got a response (network/CORS error). */
  status: number;
  /** Client-measured round trip in ms. */
  ms: number;
  headers: Partial<Record<(typeof CONSOLE_HEADERS)[number], string>>;
  body: unknown;
  error?: string;
  at: number;
};

export type LabResponse<T = unknown> = Omit<LogEntry, 'id' | 'at'> & { body: T; ok: boolean };

let nextId = 1;

export async function labFetch<T = unknown>(
  method: string,
  url: string,
  init: RequestInit = {},
  now: () => number = () => performance.now(),
): Promise<LabResponse<T>> {
  const start = now();
  try {
    const res = await fetch(url, { ...init, method, cache: 'no-store' });
    const text = await res.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    const headers: LogEntry['headers'] = {};
    for (const name of CONSOLE_HEADERS) {
      const v = res.headers.get(name);
      if (v !== null) headers[name] = v;
    }
    return {
      method,
      url,
      status: res.status,
      ms: now() - start,
      headers,
      body: body as T,
      ok: res.ok,
    };
  } catch (err) {
    return {
      method,
      url,
      status: 0,
      ms: now() - start,
      headers: {},
      body: null as T,
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function toEntry(res: LabResponse): LogEntry {
  return { ...res, id: nextId++, at: Date.now() };
}
