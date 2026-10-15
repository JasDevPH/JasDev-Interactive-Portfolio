import { ArrowLeft, ExternalLink, FolderGit2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { ArchitectureDiagram } from '@/components/architecture-diagram';
import { categoryLabel } from '@/components/project-card';
import { ProjectGallery } from '@/components/project-gallery';
import { Container } from '@/components/section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getProject, getProjects } from '@/lib/catalog';

export const revalidate = 60;
export const dynamicParams = true;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const { data } = await getProjects(); // empty when the catalog is down: pages render on demand
  return data.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProject(slug).catch(() => null);
  if (!project) return { title: 'Project not found' };
  return {
    title: project.title,
    description: project.summary,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: { title: project.title, description: project.summary, type: 'article' },
  };
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-8">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default async function CaseStudyPage({ params }: Props) {
  const { slug } = await params;
  const project = await getProject(slug);
  if (!project) notFound();

  const problem = project.problem ?? project.summary;
  const architecture = project.architecture ?? [
    { layer: 'Stack', tech: project.stack.slice(0, 10) },
  ];

  return (
    <article>
      <header className="border-b bg-muted/40">
        <Container className="py-12 sm:py-16">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/projects">
              <ArrowLeft aria-hidden /> All projects
            </Link>
          </Button>
          <div className="mt-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="outline">{categoryLabel[project.category]}</Badge>
            <span>{project.year}</span>
            <span aria-hidden>·</span>
            <span>{project.role}</span>
          </div>
          <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            {project.title}
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground text-pretty">
            {project.summary}
          </p>
          {(project.links.live || project.links.repo) && (
            <div className="mt-6 flex flex-wrap gap-3">
              {project.links.live && (
                <Button asChild>
                  <a href={project.links.live} target="_blank" rel="noopener noreferrer">
                    Live site <ExternalLink aria-hidden />
                  </a>
                </Button>
              )}
              {project.links.repo && (
                <Button asChild variant="outline">
                  <a href={project.links.repo} target="_blank" rel="noopener noreferrer">
                    <FolderGit2 aria-hidden /> Source
                  </a>
                </Button>
              )}
            </div>
          )}
        </Container>
      </header>

      <Container className="grid gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-10">
          <Block title="The problem">
            <p className="text-pretty leading-relaxed">{problem}</p>
          </Block>
          {project.solution && (
            <Block title="The solution">
              <p className="text-pretty leading-relaxed">{project.solution}</p>
            </Block>
          )}
          {project.images.length > 0 && (
            <Block title="Screenshots">
              <ProjectGallery images={project.images} />
            </Block>
          )}
          <Block title="Architecture">
            <ArchitectureDiagram layers={architecture} />
          </Block>
          {project.highlights.length > 0 && (
            <Block title="Highlights">
              <ul className="flex flex-col gap-2">
                {project.highlights.map((h) => (
                  <li key={h} className="flex gap-3">
                    <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border bg-card p-5">
            <h2 className="text-sm font-semibold">Tech stack</h2>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {project.stack.map((s) => (
                <li key={s}>
                  <Link
                    href={`/projects?stack=${encodeURIComponent(s)}`}
                    className="inline-block rounded-md bg-secondary px-2 py-0.5 font-mono text-xs text-secondary-foreground hover:bg-accent hover:text-accent-foreground"
                  >
                    {s}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {project.metrics.length > 0 && (
            <div className="rounded-xl border bg-card p-5">
              <h2 className="text-sm font-semibold">Results</h2>
              <dl className="mt-3 grid grid-cols-2 gap-4">
                {project.metrics.map((m) => (
                  <div key={m.label}>
                    <dt className="text-xs text-muted-foreground">{m.label}</dt>
                    <dd className="mt-0.5 text-xl font-semibold tracking-tight">{m.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </aside>
      </Container>
    </article>
  );
}
