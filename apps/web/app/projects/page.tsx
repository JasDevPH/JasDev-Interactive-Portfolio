import type { Metadata } from 'next';

import { ProjectExplorer, type ExplorerFilters } from '@/components/project-explorer';
import { Container } from '@/components/section';
import { getProjects, getStacks } from '@/lib/catalog';

export const metadata: Metadata = {
  title: 'Projects',
  description: 'Selected work: SaaS products, enterprise systems, client platforms and tools.',
  alternates: { canonical: '/projects' },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.length <= 100 ? s : null;
}

export default async function ProjectsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const initial: ExplorerFilters = {
    stack: one(sp.stack),
    category: one(sp.category),
    q: one(sp.q) ?? '',
  };
  // Catalog responses are cached for 60s (fetch revalidate), so per-request rendering is cheap.
  const [{ data: projects }, stacks] = await Promise.all([getProjects(), getStacks()]);

  return (
    <Container className="py-14 sm:py-20">
      <header className="max-w-2xl">
        <p className="text-sm font-medium text-primary">Portfolio</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Projects</h1>
        <p className="mt-3 text-muted-foreground">
          Filter by stack or category, or search. Data comes live from the FastAPI catalog service
          (MongoDB, cached in Redis).
        </p>
      </header>
      <div className="mt-10">
        <ProjectExplorer projects={projects} stacks={stacks} initial={initial} />
      </div>
    </Container>
  );
}
