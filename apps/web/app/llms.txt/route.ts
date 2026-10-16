import { getProjects } from '@/lib/catalog';
import { buildLlmsTxt } from '@/lib/llms';
import { site } from '@/lib/site';

/** /llms.txt for AI assistants (lib/llms.ts). Rebuilt hourly so new projects appear. */
export const revalidate = 3600;

export async function GET() {
  const { data: projects } = await getProjects();
  return new Response(buildLlmsTxt(projects, site.url), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
