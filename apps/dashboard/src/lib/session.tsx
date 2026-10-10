import { createContext, use, useSyncExternalStore, type ReactNode } from 'react';

import type { Api } from './api';
import type { AuthClient, Mode, Session } from './auth';

type Services = { auth: AuthClient; api: Api };
const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({ value, children }: { value: Services; children: ReactNode }) {
  return <ServicesContext value={value}>{children}</ServicesContext>;
}

export function useServices(): Services {
  const ctx = use(ServicesContext);
  if (!ctx) throw new Error('useServices must be used inside <ServicesProvider>');
  return ctx;
}

export function useSession(): Session {
  const { auth } = useServices();
  return useSyncExternalStore(auth.subscribe, auth.getSession);
}

/** Current mode; routes under the auth guard always have one. */
export function useMode(): Mode {
  return useSession()?.mode ?? 'demo';
}
