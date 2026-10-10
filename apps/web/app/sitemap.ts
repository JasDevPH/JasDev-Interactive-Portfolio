import type { MetadataRoute } from 'next';

import { avoidEmptyPrerender, getProjects } from '@/lib/catalog';
import { site } from '@/lib/site';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = site.url.replace(/\/+$/, '');
  const staticRoutes = ['', '/projects', '/lab', '/about', '/contact'].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: 'weekly' as const,
    priority: path === '' ? 1 : 0.7,
  }));
  const { data: projects, ok } = await getProjects();
  if (!ok) await avoidEmptyPrerender();
  const projectRoutes = projects.map((p) => ({
    url: `${base}/projects/${p.slug}`,
    lastModified: new Date(p.updatedAt),
    changeFrequency: 'monthly' as const,
    priority: p.featured ? 0.8 : 0.6,
  }));
  return [...staticRoutes, ...projectRoutes];
}
