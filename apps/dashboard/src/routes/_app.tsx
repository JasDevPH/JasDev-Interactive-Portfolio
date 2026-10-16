import { createFileRoute, Link, Outlet, redirect, useNavigate } from '@tanstack/react-router';
import {
  ExternalLink,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  LogOut,
  ReceiptText,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { config } from '@/lib/config';
import { useServices, useSession } from '@/lib/session';

/** Auth guard: every dashboard page needs an admin session or demo mode. */
export const Route = createFileRoute('/_app')({
  beforeLoad: ({ context, location }) => {
    if (!context.auth.getSession()) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
  },
  component: AppShell,
});

const nav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/orders', label: 'Orders', icon: ReceiptText },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
] as const;

function AppShell() {
  const session = useSession();
  const { auth } = useServices();
  const navigate = useNavigate();

  async function signOut() {
    await auth.logout();
    await navigate({ to: '/login', search: {} });
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside className="border-b bg-card md:border-r md:border-b-0">
        <div className="md:sticky md:top-0">
          <div className="flex items-center gap-2 px-4 py-4 text-primary">
            <LayoutDashboard className="size-5" aria-hidden />
            <span className="font-semibold">JasDev</span>
            <span className="text-muted-foreground">Dashboard</span>
          </div>
          <nav aria-label="Dashboard" className="flex gap-1 overflow-x-auto px-2 pb-3 md:flex-col">
            {nav.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: to === '/' }}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[status=active]:bg-accent data-[status=active]:font-medium data-[status=active]:text-accent-foreground"
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            ))}
            <a
              href={`${config.webUrl}/lab`}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 md:mt-4"
            >
              <ExternalLink className="size-4" aria-hidden />
              Back to the Lab
            </a>
          </nav>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-end gap-3 border-b px-4 py-3 sm:px-6">
          {session?.mode === 'demo' ? (
            <Badge tone="warning" data-testid="mode-badge">
              Demo mode · read-only
            </Badge>
          ) : (
            <Badge tone="primary" data-testid="mode-badge">
              Admin · {session?.user.email}
            </Badge>
          )}
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut aria-hidden />
            {session?.mode === 'demo' ? 'Exit demo' : 'Sign out'}
          </Button>
        </header>
        {session?.mode === 'demo' && (
          <p className="border-b bg-amber-500/10 px-4 py-2 text-sm text-amber-800 sm:px-6 dark:text-amber-200">
            You are viewing a sample admin experience. Data comes from public endpoints (orders are
            anonymized) and every write is disabled.
          </p>
        )}
        <main id="main" className="flex-1 px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
