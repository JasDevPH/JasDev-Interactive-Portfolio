import { checkServices } from '@/lib/service-status';

/**
 * Live readiness of the three backends, for the home ticker and the footer dot. Checked from
 * the server (no CORS, works on any deployment URL) and cached at the edge for 10 s so a busy
 * page never turns into a flood of /ready calls.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const services = await checkServices();
  return Response.json(
    { services, checkedAt: new Date().toISOString() },
    { headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' } },
  );
}
