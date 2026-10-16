/**
 * PROTOTYPE (branch prototype/home-redesign): live status of the three backends for the home
 * redesign variants. Called server-side so it works from any origin (preview URLs are not in
 * the services' CORS allowlists).
 */
import { endpoints } from '@/lib/lab/endpoints';

export const dynamic = 'force-dynamic';

const SERVICES = [
  { id: 'gateway', name: 'Gateway', lang: 'TypeScript', url: endpoints.gateway },
  { id: 'catalog', name: 'Catalog', lang: 'Python', url: endpoints.catalog },
  { id: 'engine', name: 'Engine', lang: 'Go', url: endpoints.engine },
] as const;

export async function GET() {
  const services = await Promise.all(
    SERVICES.map(async ({ url, ...s }) => {
      const started = performance.now();
      try {
        const res = await fetch(`${url}/ready`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(4_000),
        });
        return { ...s, ok: res.ok, ms: Math.round(performance.now() - started) };
      } catch {
        return { ...s, ok: false, ms: null };
      }
    }),
  );
  return Response.json({ services, checkedAt: new Date().toISOString() });
}
