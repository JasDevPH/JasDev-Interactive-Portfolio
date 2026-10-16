'use client';

/**
 * PROTOTYPE (branch prototype/home-redesign): data shape and live-status hook shared by the
 * three home page variants. Throwaway: the winning variant is rewritten properly.
 */
import type { Project } from '@jasdev/contracts';
import { useEffect, useState } from 'react';

import type { Experience } from '@/lib/profile';
import type { ProcessStage, SkillTile } from '@/lib/site';

export type HomeData = {
  featured: Project[];
  /** Every published project, for the "view more" link. */
  projectCount: number;
  skills: SkillTile[];
  stages: ProcessStage[];
  experience: Experience[];
  awards: readonly { title: string; event: string; date: string }[];
  photo: string;
  name: string;
  email: string;
};

export const HEADLINE = 'I build production-grade web platforms, from requirements to deployment.';
export const INTRO =
  'Full-stack developer in Antipolo City, Philippines. I turn business requirements into secure, scalable systems: TypeScript, Python and Go services, Postgres and MongoDB, deployed and monitored.';

export type ServiceStatus = {
  id: string;
  name: string;
  lang: string;
  ok: boolean;
  ms: number | null;
};

/** Polls the three backends every 8 s; the numbers ticking over is the hero's signature moment. */
export function useLiveStatus() {
  const [services, setServices] = useState<ServiceStatus[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/prototype-status', { cache: 'no-store' });
        const body = (await res.json()) as { services: ServiceStatus[] };
        if (!cancelled) setServices(body.services);
      } catch {
        // Keep the last reading.
      }
    }
    void load();
    const id = setInterval(load, 8_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  const allUp = services?.every((s) => s.ok) ?? false;
  return { services, allUp };
}
