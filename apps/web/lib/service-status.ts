import { endpoints } from '@/lib/lab/endpoints';

export type ServiceStatus = {
  id: string;
  name: string;
  lang: string;
  ok: boolean;
  /** Round trip from the web server to the service's /ready, or null when unreachable. */
  ms: number | null;
};

const SERVICES = [
  { id: 'gateway', name: 'Gateway', lang: 'TypeScript', url: endpoints.gateway },
  { id: 'catalog', name: 'Catalog', lang: 'Python', url: endpoints.catalog },
  { id: 'engine', name: 'Engine', lang: 'Go', url: endpoints.engine },
] as const;

/** Calls each backend's /ready from the server and times it. Never throws. */
export async function checkServices(
  fetcher: typeof fetch = fetch,
  now: () => number = () => performance.now(),
): Promise<ServiceStatus[]> {
  return Promise.all(
    SERVICES.map(async ({ url, ...s }) => {
      const started = now();
      try {
        const res = await fetcher(`${url}/ready`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(4_000),
        });
        return { ...s, ok: res.ok, ms: Math.round(now() - started) };
      } catch {
        return { ...s, ok: false, ms: null };
      }
    }),
  );
}
