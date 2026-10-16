import { buildArdManifest, publicJson } from '@/lib/ard';
import { site } from '@/lib/site';

/** Agentic Resource Discovery manifest (lib/ard.ts). */
export const dynamic = 'force-static';

export function GET() {
  return publicJson(buildArdManifest(site.url));
}
