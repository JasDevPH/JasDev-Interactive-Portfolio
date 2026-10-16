import { createFileRoute } from '@tanstack/react-router';

import { InboxView } from '@/components/inbox';
import { PageHeader } from '@/components/page';
import { InboxSearch } from '@/lib/search';
import { useMode } from '@/lib/session';

export const Route = createFileRoute('/_app/inbox')({
  validateSearch: InboxSearch,
  component: InboxPage,
});

function InboxPage() {
  const { folder, thread } = Route.useSearch();
  const navigate = Route.useNavigate();
  const mode = useMode();

  return (
    <>
      <PageHeader
        title="Inbox"
        description={
          mode === 'admin'
            ? 'Contact-form inquiries and replies to contact@. Answers go out from that address, in the same thread.'
            : 'Sample conversations. Real inquiries are only visible to the admin.'
        }
      />
      <InboxView
        folder={folder}
        threadId={thread}
        onSelect={(id) => void navigate({ search: (prev) => ({ ...prev, thread: id }) })}
        onFolder={(f) => void navigate({ search: { folder: f } })}
      />
    </>
  );
}
