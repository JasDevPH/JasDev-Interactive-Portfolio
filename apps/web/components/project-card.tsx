import type { Project } from '@jasdev/contracts';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export const categoryLabel: Record<Project['category'], string> = {
  web: 'Web',
  saas: 'SaaS',
  mobile: 'Mobile',
  ai: 'AI',
  enterprise: 'Enterprise',
  tooling: 'Tooling',
  client: 'Client work',
};

/** Archive card (Work page): screenshot, meta line, title, summary and the first few stack items. */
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
      className="group flex h-full flex-col outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-xl"
    >
      <span className="relative block aspect-16/10 overflow-hidden rounded-xl border bg-muted">
        {project.images[0] && (
          <Image
            src={project.images[0].src}
            alt=""
            fill
            sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 100vw"
            className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
          />
        )}
        <span className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <ArrowUpRight aria-hidden className="size-4" />
        </span>
      </span>
      <span className="mt-4 font-mono text-xs text-muted-foreground uppercase">
        {categoryLabel[project.category]} · {project.year}
        {project.featured && <span className="text-primary"> · Featured</span>}
      </span>
      <Heading className="mt-1 font-display text-lg font-bold tracking-tight transition-colors group-hover:text-primary">
        {project.title}
      </Heading>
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
    </Link>
  );
}
