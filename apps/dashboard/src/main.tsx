import './styles.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { createApi } from './lib/api';
import { AuthClient } from './lib/auth';
import { config } from './lib/config';
import { startSentry } from './lib/sentry';
import { ServicesProvider } from './lib/session';
import { routeTree } from './routeTree.gen';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: true } },
});
const auth = new AuthClient(config.gatewayUrl);
const api = createApi(auth);

const router = createRouter({
  routeTree,
  context: { queryClient, auth },
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

// Re-run route guards when the session changes (sign-out, or a refresh token that expired).
// Cached data belongs to the previous session, so drop it.
let lastMode = auth.getSession()?.mode;
auth.subscribe(() => {
  const mode = auth.getSession()?.mode;
  if (mode !== lastMode) {
    lastMode = mode;
    queryClient.clear();
    void router.invalidate();
  }
});

// Resume the session (refresh cookie or demo flag) before the first route guard runs.
void auth.restore().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ServicesProvider value={{ auth, api }}>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </ServicesProvider>
    </StrictMode>,
  );
  startSentry();
});
