import type { Project } from '@jasdev/contracts';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { CountUp } from '@/components/motion/count-up';
import { Reveal } from '@/components/motion/reveal';
import { categoryLabel } from '@/components/project-card';
import { cn } from '@/lib/utils';

/**
 * A featured case study shown large and results-first (Work page): problem in a sentence,
 * the headline numbers, and a big screenshot. Rows alternate sides on wide screens.
 */
export function FeaturedCase({ project, index }: { project: Project; index: number }) {
  const flip = index % 2 === 1;
  return (
    <Reveal>
      <Link
        href={`/projects/${project.slug}`}
        className="group grid items-center gap-8 rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:grid-cols-2 lg:gap-14"
        data-testid="featured-case"
      >
        <div className={cn(flip && 'lg:order-2')}>
          <p className="font-mono text-xs text-muted-foreground uppercase">
            {String(index + 1).padStart(2, '0')} · {categoryLabel[project.category]} ·{' '}
            {project.year} · {project.role}
          </p>
          <h3 className="mt-3 font-display text-3xl font-extrabold tracking-tight transition-colors group-hover:text-primary sm:text-4xl">
            {project.title}
          </h3>
          <p className="mt-4 text-muted-foreground text-pretty">
            {project.problem ?? project.summary}
          </p>
          {project.metrics.length > 0 && (
            <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
              {project.metrics.slice(0, 3).map((m) => (
                // dt before dd in the markup (valid <dl>), number shown on top.
                <div key={m.label} className="flex flex-col-reverse">
                  <dt className="text-xs text-muted-foreground">{m.label}</dt>
                  <dd className="font-display text-4xl font-extrabold text-primary">
                    <CountUp value={m.value} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <span className="mt-7 inline-flex items-center gap-1.5 font-semibold">
            Read the case study
            <ArrowUpRight
              aria-hidden
              className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </span>
        </div>
        <div className="relative aspect-16/10 overflow-hidden rounded-2xl border bg-muted">
          {project.images[0] && (
            <Image
              src={project.images[0].src}
              alt={project.images[0].alt}
              fill
              sizes="(min-width: 1024px) 34rem, 100vw"
              className="object-cover object-top transition-transform duration-700 group-hover:scale-[1.04]"
            />
          )}
        </div>
      </Link>
    </Reveal>
  );
}
