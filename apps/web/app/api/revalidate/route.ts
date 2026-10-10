import { revalidateTag } from 'next/cache';

import { keyMatches } from '@/lib/service-key';

/**
 * On-demand revalidation, called by the gateway after an admin edits the catalog from the
 * dashboard. Only the gateway knows WEB_SERVICE_KEY. `expire: 0` drops cached catalog fetches
 * immediately, so the next visit to /projects shows the change.
 */
export function POST(request: Request): Response {
  if (!keyMatches(request.headers.get('x-web-key'), process.env.WEB_SERVICE_KEY)) {
    return Response.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid service key' } },
      { status: 401 },
    );
  }
  revalidateTag('catalog', { expire: 0 });
  return Response.json({ revalidated: true }, { headers: { 'Cache-Control': 'no-store' } });
}
