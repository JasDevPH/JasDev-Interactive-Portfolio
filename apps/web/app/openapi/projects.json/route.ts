import { buildProjectsOpenApi, publicJson } from '@/lib/ard';
import { endpoints } from '@/lib/lab/endpoints';
import { site } from '@/lib/site';

/** OpenAPI description of the public projects API, referenced from the ARD manifest. */
export const dynamic = 'force-static';

export function GET() {
  return publicJson(buildProjectsOpenApi(endpoints.catalog, site.url));
}
