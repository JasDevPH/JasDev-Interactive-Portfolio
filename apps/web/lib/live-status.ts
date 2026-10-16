'use client';

import { useEffect, useState } from 'react';

import type { ServiceStatus } from '@/lib/service-status';

export type { ServiceStatus };

const POLL_MS = 15_000;

/**
 * Live status of the three backends from /api/status. Polls every 15 s while the tab is
 * visible; the last reading is kept on errors.
 */
export function useLiveStatus() {
  const [services, setServices] = useState<ServiceStatus[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      if (document.visibilityState === 'visible') {
        try {
          const res = await fetch('/api/status');
          const body = (await res.json()) as { services: ServiceStatus[] };
          if (!cancelled) setServices(body.services);
        } catch {
          // Keep the last reading.
        }
      }
      if (!cancelled) timer = setTimeout(load, POLL_MS);
    }
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return {
    services,
    /** null until the first reading arrives. */
    allUp: services ? services.every((s) => s.ok) : null,
  };
}
