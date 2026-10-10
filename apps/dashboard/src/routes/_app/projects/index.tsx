import { PROJECT_CATEGORIES, type ProjectCategory } from '@jasdev/contracts';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ExternalLink, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Loading, PageHeader, QueryError } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { config } from '@/lib/config';
import { useDeleteProject, useProjects } from '@/lib/queries';
import { ProjectsSearch } from '@/lib/search';
import { useMode } from '@/lib/session';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/projects/')({
  validateSearch: ProjectsSearch,
  component: ProjectsPage,
});

function ProjectsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const mode = useMode();
  const readOnly = mode !== 'admin';
  const projects = useProjects();
  const remove = useDeleteProject();
  const [confirming, setConfirming] = useState<string | null>(null);

  const q = search.q?.toLowerCase();
  const rows = (projects.data ?? []).filter(
    (p) =>
      (!search.category || p.category === search.category) &&
      (!q || `${p.title} ${p.slug} ${p.stack.join(' ')}`.toLowerCase().includes(q)),
  );

  return (
    <>
      <PageHeader
        title="Projects"
        description="The catalog behind the website. Edits go gateway → catalog (service key) and refresh the site."
        actions={
          readOnly ? (
            <Button disabled title="Demo mode is read-only">
              <Plus aria-hidden />
              New project
            </Button>
          ) : (
            <Link to="/projects/new" className={buttonClass()}>
              <Plus aria-hidden />
              New project
            </Link>
          )
        }
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          type="search"
          aria-label="Search projects"
          placeholder="Search title, slug or stack…"
          className="sm:max-w-xs"
          value={search.q ?? ''}
          onChange={(e) =>
            void navigate({
              search: (prev) => ({ ...prev, q: e.target.value || undefined }),
              replace: true,
            })
          }
        />
        <Select
          aria-label="Filter by category"
          className="sm:w-44"
          value={search.category ?? ''}
          onChange={(e) =>
            void navigate({
              search: (prev) => ({
                ...prev,
                category: (e.target.value || undefined) as ProjectCategory | undefined,
              }),
              replace: true,
            })
          }
        >
          <option value="">All categories</option>
          {PROJECT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>

      {remove.isError && (
        <div className="mb-4">
          <QueryError error={remove.error} />
        </div>
      )}

      {projects.isPending ? (
        <Loading label="projects" />
      ) : projects.isError ? (
        <QueryError error={projects.error} />
      ) : (
        <ul className="divide-y rounded-lg border" aria-label="Projects">
          {rows.map((p) => (
            <li
              key={p.slug}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center"
              data-testid={`project-${p.slug}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{p.title}</span>
                  {p.featured && (
                    <Badge tone="primary">
                      <Star className="size-3" aria-hidden />
                      featured
                    </Badge>
                  )}
                  <Badge>{p.category}</Badge>
                  <span className="text-xs text-muted-foreground">{p.year}</span>
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{p.summary}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={`${config.webUrl}/projects/${p.slug}`}
                  className={buttonClass('ghost', 'icon')}
                  aria-label={`Open ${p.title} on the website`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink />
                </a>
                <Link
                  to="/projects/$slug"
                  params={{ slug: p.slug }}
                  className={buttonClass('ghost', 'icon')}
                  aria-label={`${readOnly ? 'View' : 'Edit'} ${p.title}`}
                >
                  <Pencil />
                </Link>
                {confirming === p.slug ? (
                  <span className="flex items-center gap-1">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setConfirming(null);
                        remove.mutate(p.slug);
                      }}
                    >
                      Delete
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${p.title}`}
                    title={readOnly ? 'Demo mode is read-only' : undefined}
                    disabled={readOnly}
                    className={cn(!readOnly && 'hover:text-destructive')}
                    onClick={() => setConfirming(p.slug)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="p-10 text-center text-sm text-muted-foreground">No projects match.</li>
          )}
        </ul>
      )}
    </>
  );
}
