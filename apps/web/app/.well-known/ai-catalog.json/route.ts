import { buildArdManifest, publicJson } from '@/lib/ard';
import { site } from '@/lib/site';

/** Legacy ARD location, still checked by Lighthouse's audit: same manifest as ard.json. */
export const dynamic = 'force-static';

export function GET() {
  return publicJson(buildArdManifest(site.url));
}
