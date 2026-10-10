import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { createApi } from '@/lib/api';
import { AuthClient } from '@/lib/auth';
import { config } from '@/lib/config';
import { ServicesProvider } from '@/lib/session';

/** Real AuthClient + API + a fresh QueryClient per test; the network is MSW. */
export function makeServices() {
  const auth = new AuthClient(config.gatewayUrl);
  const api = createApi(auth);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider value={{ auth, api }}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ServicesProvider>
  );
  return { auth, api, queryClient, wrapper };
}
