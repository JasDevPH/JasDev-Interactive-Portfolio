import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import { PageHeader } from '@/components/page';
import { ProjectForm } from '@/components/project-form';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useCreateProject } from '@/lib/queries';
import { useMode } from '@/lib/session';

export const Route = createFileRoute('/_app/projects/new')({ component: NewProject });

function NewProject() {
  const create = useCreateProject();
  const navigate = useNavigate();
  const readOnly = useMode() !== 'admin';

  return (
    <>
      <PageHeader
        title="New project"
        description="Validated here and again by the gateway and the catalog."
        actions={
          <Link to="/projects" className={buttonClass('outline')}>
            <ArrowLeft aria-hidden />
            All projects
          </Link>
        }
      />
      <Card className="max-w-3xl">
        <ProjectForm
          mode="create"
          readOnly={readOnly}
          onSubmit={async (input) => {
            const created = await create.mutateAsync(input);
            await navigate({ to: '/projects/$slug', params: { slug: created.slug } });
          }}
        />
      </Card>
    </>
  );
}
