import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';

import { buttonClass } from '@/components/ui/button';
import type { AuthClient } from '@/lib/auth';

export type RouterContext = { queryClient: QueryClient; auth: AuthClient };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: () => (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <p className="mt-2 text-muted-foreground">That dashboard page does not exist.</p>
        <Link to="/" className={`${buttonClass('outline')} mt-4`}>
          Back to overview
        </Link>
      </div>
    </main>
  ),
});
