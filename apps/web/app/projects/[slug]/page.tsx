import { ArrowLeft, ArrowRight, ExternalLink, FolderGit2 } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { ArchitectureDiagram } from '@/components/architecture-diagram';
import { CountUp } from '@/components/motion/count-up';
import { categoryLabel } from '@/components/project-card';
import { ProjectGallery } from '@/components/project-gallery';
import { Container } from '@/components/section';
import { Button } from '@/components/ui/button';
import { getProject, getProjects } from '@/lib/catalog';
import { jsonLdScript, metaDescription, pageMetadata, projectJsonLd } from '@/lib/seo';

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
  if (!project) return { title: 'Project not found', robots: { index: false } };
  const shot = project.images[0];
  return pageMetadata({
    title: project.title,
    description: metaDescription(project.summary),
    path: `/projects/${project.slug}`,
    type: 'article',
    ...(shot ? { image: { url: shot.src, alt: shot.alt, width: 1440, height: 900 } } : {}),
  });
}

function Section({
  id,
  n,
  title,
  children,
}: {
  id: string;
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t pt-10">
      <p className="font-mono text-xs text-brand">{String(n).padStart(2, '0')}</p>
      <h2 id={`${id}-heading`} className="mt-1 font-display text-2xl font-bold sm:text-3xl">
        {title}
      </h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

/**
 * Case study, one structure for every project (redesign brief Q17):
 * context → problem → approach and architecture → results → stack → screenshots.
 */
export default async function CaseStudyPage({ params }: Props) {
  const { slug } = await params;
  const project = await getProject(slug);
  if (!project) notFound();

  const { data: all } = await getProjects();
  const index = all.findIndex((p) => p.slug === project.slug);
  const next = all.length > 1 ? all[(index + 1) % all.length] : undefined;

  const problem = project.problem ?? project.summary;
  const architecture = project.architecture ?? [
    { layer: 'Stack', tech: project.stack.slice(0, 10) },
  ];
  const hero = project.images[0];

  const sections = [
    { id: 'context', title: 'Context' },
    { id: 'problem', title: 'The problem' },
    { id: 'approach', title: 'The approach' },
    ...(project.metrics.length > 0 ? [{ id: 'results', title: 'Results' }] : []),
    { id: 'stack', title: 'Tech stack' },
    ...(project.images.length > 0 ? [{ id: 'screenshots', title: 'Screenshots' }] : []),
  ];
  const num = (id: string) => sections.findIndex((s) => s.id === id) + 1;

  return (
    <article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLdScript(projectJsonLd(project))}
      />
      <header className="dark bg-background text-foreground">
        <Container className="pt-10 pb-14 sm:pb-20">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/projects">
              <ArrowLeft aria-hidden /> All work
            </Link>
          </Button>
          <p className="mt-10 font-mono text-xs text-muted-foreground uppercase">
            {categoryLabel[project.category]} · {project.year} · {project.role}
          </p>
          <h1 className="mt-4 max-w-4xl font-display text-4xl font-extrabold tracking-tight text-balance sm:text-7xl">
            {project.title}
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
            {project.summary}
          </p>
          {(project.links.live || project.links.repo) && (
            <div className="mt-8 flex flex-wrap gap-3">
              {project.links.live && (
                <Button asChild className="rounded-full">
                  <a href={project.links.live} target="_blank" rel="noopener noreferrer">
                    Live site <ExternalLink aria-hidden />
                  </a>
                </Button>
              )}
              {project.links.repo && (
                <Button asChild variant="outline" className="rounded-full">
                  <a href={project.links.repo} target="_blank" rel="noopener noreferrer">
                    <FolderGit2 aria-hidden /> Source
                  </a>
                </Button>
              )}
            </div>
          )}
          {hero && (
            <div className="relative mt-12 aspect-video overflow-hidden rounded-2xl border bg-muted">
              <Image
                src={hero.src}
                alt={hero.alt}
                fill
                preload
                fetchPriority="high"
                sizes="(min-width: 1152px) 72rem, 100vw"
                className="object-cover object-top"
              />
            </div>
          )}
        </Container>
      </header>

      <Container className="grid gap-12 py-16 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Case study sections" className="hidden lg:block">
          <ol className="sticky top-24 flex flex-col gap-2 font-mono text-xs">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-muted-foreground hover:text-brand">
                  {String(i + 1).padStart(2, '0')} {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex min-w-0 flex-col gap-14">
          <Section id="context" n={num('context')} title="Context">
            <dl className="grid gap-6 sm:grid-cols-3">
              {[
                ['Role', project.role],
                ['Year', String(project.year)],
                ['Category', categoryLabel[project.category]],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="font-mono text-xs text-muted-foreground uppercase">{k}</dt>
                  <dd className="mt-1 font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="problem" n={num('problem')} title="The problem">
            <p className="max-w-3xl text-lg leading-relaxed text-pretty">{problem}</p>
          </Section>

          <Section id="approach" n={num('approach')} title="The approach">
            {project.solution && (
              <p className="max-w-3xl text-lg leading-relaxed text-pretty">{project.solution}</p>
            )}
            <h3 className="mt-10 font-mono text-xs text-muted-foreground uppercase">
              Architecture
            </h3>
            <div className="mt-4 max-w-3xl">
              <ArchitectureDiagram layers={architecture} />
            </div>
            {project.highlights.length > 0 && (
              <>
                <h3 className="mt-10 font-mono text-xs text-muted-foreground uppercase">
                  Highlights
                </h3>
                <ul className="mt-4 flex max-w-3xl flex-col gap-3">
                  {project.highlights.map((h) => (
                    <li key={h} className="flex gap-3">
                      <span
                        aria-hidden
                        className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary"
                      />
                      <span className="text-pretty">{h}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Section>

          {project.metrics.length > 0 && (
            <Section id="results" n={num('results')} title="Results">
              <dl className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                {project.metrics.map((m) => (
                  <div
                    key={m.label}
                    className="flex flex-col-reverse border-l-2 border-primary pl-4"
                  >
                    <dt className="text-sm text-muted-foreground">{m.label}</dt>
                    <dd className="font-display text-4xl font-extrabold text-brand">
                      <CountUp value={m.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}

          <Section id="stack" n={num('stack')} title="Tech stack">
            <ul className="flex flex-wrap gap-2">
              {project.stack.map((s) => (
                <li key={s}>
                  <Link
                    href={`/projects?stack=${encodeURIComponent(s)}`}
                    className="inline-block rounded-full border px-3 py-1 font-mono text-xs hover:border-primary hover:text-brand"
                  >
                    {s}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">
              Select a technology to see every project that uses it.
            </p>
          </Section>

          {project.images.length > 0 && (
            <Section id="screenshots" n={num('screenshots')} title="Screenshots">
              <ProjectGallery images={project.images} />
            </Section>
          )}
        </div>
      </Container>

      <footer className="border-t">
        <Container className="grid gap-6 py-14 md:grid-cols-2">
          {next && next.slug !== project.slug && (
            <Link
              href={`/projects/${next.slug}`}
              className="group rounded-2xl border p-6 transition-colors hover:border-primary sm:p-8"
            >
              <span className="font-mono text-xs text-muted-foreground">NEXT PROJECT</span>
              <span className="mt-2 flex items-center justify-between gap-4 font-display text-2xl font-bold group-hover:text-brand">
                {next.title}
                <ArrowRight
                  aria-hidden
                  className="size-6 shrink-0 transition-transform group-hover:translate-x-1"
                />
              </span>
            </Link>
          )}
          <Link
            href="/contact?topic=project"
            className="group rounded-2xl bg-primary p-6 text-primary-foreground sm:p-8"
          >
            <span className="font-mono text-xs">HAVE A SIMILAR PROJECT?</span>
            <span className="mt-2 flex items-center justify-between gap-4 font-display text-2xl font-bold">
              Let&apos;s scope it
              <ArrowRight
                aria-hidden
                className="size-6 shrink-0 transition-transform group-hover:translate-x-1"
              />
            </span>
          </Link>
        </Container>
      </footer>
    </article>
  );
}
