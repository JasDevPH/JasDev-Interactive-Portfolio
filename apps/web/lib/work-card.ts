import type { Project } from '@jasdev/contracts';

/** Only what a Selected Work card shows: the full case study would be serialized for nothing. */
export type WorkCard = Pick<Project, 'slug' | 'title' | 'summary' | 'images' | 'metrics'>;

export function toWorkCard(p: Project): WorkCard {
  return {
    slug: p.slug,
    title: p.title,
    summary: p.summary,
    images: p.images.slice(0, 1),
    metrics: p.metrics.slice(0, 1),
  };
}
