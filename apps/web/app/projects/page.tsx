import type { Metadata } from 'next';

import { FeaturedCase } from '@/components/featured-case';
import { ProjectExplorer, type ExplorerFilters } from '@/components/project-explorer';
import { Container } from '@/components/section';
import { getProjects, getStacks } from '@/lib/catalog';
import { pageMetadata } from '@/lib/seo';
import { homeFeatured } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'Work',
  description:
    'Case studies by Jay Arnon Sinahunon: a Go leave-management HRIS, a payroll and attendance platform, an AI codebase explorer, and the full project archive.',
  path: '/projects',
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.length <= 100 ? s : null;
}

/** Work: a dark header, the three featured case studies shown large, then the filterable archive. */
export default async function WorkPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const initial: ExplorerFilters = {
    stack: one(sp.stack),
    category: one(sp.category),
    q: one(sp.q) ?? '',
  };
  // Catalog responses are cached for 60s (fetch revalidate), so per-request rendering is cheap.
  const [{ data: projects }, stacks] = await Promise.all([getProjects(), getStacks()]);
  const featured = homeFeatured.flatMap((slug) => projects.filter((p) => p.slug === slug));
  const filtered = Boolean(initial.stack || initial.category || initial.q);

  return (
    <>
      <header className="dark border-b bg-background text-foreground">
        <Container className="py-16 sm:py-24">
          <p className="font-mono text-xs text-muted-foreground">
            {projects.length} PROJECTS · LIVE FROM THE CATALOG SERVICE
          </p>
          <h1 className="mt-4 font-display text-5xl font-extrabold tracking-tight sm:text-8xl">
            Work<span className="text-brand">.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-muted-foreground text-pretty">
            Systems I have designed, built and shipped: enterprise platforms in production, client
            sites, SaaS and AI tools. Each case study covers the problem, the approach, the
            architecture and the results.
          </p>
        </Container>
      </header>

      {/* Shared filter links land straight on the archive, so the showcase only shows unfiltered. */}
      {featured.length > 0 && !filtered && (
        <section aria-labelledby="featured-heading" className="border-b py-20">
          <Container>
            <h2 id="featured-heading" className="font-display text-3xl font-extrabold sm:text-4xl">
              Featured case studies
            </h2>
            <div className="mt-12 flex flex-col gap-20">
              {featured.map((p, i) => (
                <FeaturedCase key={p.slug} project={p} index={i} />
              ))}
            </div>
          </Container>
        </section>
      )}

      <section aria-labelledby="archive-heading" className="py-20">
        <Container>
          <h2 id="archive-heading" className="font-display text-3xl font-extrabold sm:text-4xl">
            The full archive
          </h2>
          <p className="mt-2 text-muted-foreground">
            Filter by stack or category, or search. Links keep your filters, so you can share them.
          </p>
          <div className="mt-8">
            <ProjectExplorer projects={projects} stacks={stacks} initial={initial} />
          </div>
        </Container>
      </section>
    </>
  );
}
