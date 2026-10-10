import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, CheckCircle2, ExternalLink } from 'lucide-react';
import { useState } from 'react';

import { Loading, PageHeader, QueryError } from '@/components/page';
import { ProjectForm } from '@/components/project-form';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { config } from '@/lib/config';
import { useProjects, useUpdateProject } from '@/lib/queries';
import { useMode } from '@/lib/session';

export const Route = createFileRoute('/_app/projects/$slug')({ component: EditProject });

function EditProject() {
  const { slug } = Route.useParams();
  const projects = useProjects();
  const update = useUpdateProject();
  const readOnly = useMode() !== 'admin';
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const project = projects.data?.find((p) => p.slug === slug);

  return (
    <>
      <PageHeader
        title={project?.title ?? slug}
        description={
          readOnly
            ? 'Read-only view (demo mode).'
            : 'Changes appear on the website right after saving.'
        }
        actions={
          <div className="flex gap-2">
            <a
              href={`${config.webUrl}/projects/${slug}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClass('outline')}
            >
              <ExternalLink aria-hidden />
              View on site
            </a>
            <Link to="/projects" className={buttonClass('outline')}>
              <ArrowLeft aria-hidden />
              All projects
            </Link>
          </div>
        }
      />
      {projects.isPending ? (
        <Loading label="project" />
      ) : projects.isError ? (
        <QueryError error={projects.error} />
      ) : !project ? (
        <p className="text-muted-foreground">No project with the slug “{slug}”.</p>
      ) : (
        <Card className="max-w-3xl">
          {savedAt && (
            <p role="status" className="mb-4 flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="size-4" aria-hidden />
              Saved. The website cache was refreshed.
            </p>
          )}
          {/* Re-mount after a save so the form starts from the server's copy. */}
          <ProjectForm
            key={`${project.slug}-${savedAt ?? 0}`}
            mode="edit"
            project={project}
            readOnly={readOnly}
            onSubmit={async (patch) => {
              await update.mutateAsync({ slug: project.slug, patch });
              setSavedAt(Date.now());
            }}
          />
        </Card>
      )}
    </>
  );
}
