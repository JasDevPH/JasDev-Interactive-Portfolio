import type { Project } from '@jasdev/contracts';
import { ArrowRight, Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';

export const categoryLabel: Record<Project['category'], string> = {
  web: 'Web',
  saas: 'SaaS',
  mobile: 'Mobile',
  ai: 'AI',
  enterprise: 'Enterprise',
  tooling: 'Tooling',
  client: 'Client work',
};

export function ProjectCard({
  project,
  headingLevel = 'h3',
}: {
  project: Project;
  headingLevel?: 'h2' | 'h3';
}) {
  const Heading = headingLevel;
  return (
    <Link
      href={`/projects/${project.slug}`}
      data-testid="project-card"
      className="group flex h-full flex-col rounded-xl border bg-card p-5 outline-none transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {project.images[0] && (
        <span className="relative -mx-1 -mt-1 mb-4 block aspect-[16/10] overflow-hidden rounded-lg border bg-muted">
          <Image
            src={project.images[0].src}
            alt=""
            fill
            sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 100vw"
            className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </span>
      )}
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <Badge variant="outline">{categoryLabel[project.category]}</Badge>
          {project.year}
        </span>
        {project.featured && (
          <span className="flex items-center gap-1 text-primary">
            <Star aria-hidden className="size-3.5 fill-current" />
            Featured
          </span>
        )}
      </div>
      <Heading className="mt-4 text-lg font-semibold tracking-tight">{project.title}</Heading>
      <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{project.summary}</p>
      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Tech stack">
        {project.stack.slice(0, 5).map((s) => (
          <li
            key={s}
            className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] text-secondary-foreground"
          >
            {s}
          </li>
        ))}
      </ul>
      <span className="mt-auto flex items-center gap-1 pt-5 text-sm font-medium text-primary">
        Read case study
        <ArrowRight
          aria-hidden
          className="size-4 transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}
