import type { Project, ProjectInput, ProjectPatch } from '@jasdev/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchReadiness } from './api';
import type { ServiceId } from './config';
import { useMode, useServices } from './session';

export const keys = {
  orders: (mode: string) => ['orders', mode] as const,
  projects: (mode: string) => ['projects', mode] as const,
  health: (service: ServiceId) => ['health', service] as const,
  visits: ['visits'] as const,
};

export function useOrders() {
  const { api } = useServices();
  const mode = useMode();
  return useQuery({ queryKey: keys.orders(mode), queryFn: () => api.orders(mode) });
}

export function useProjects() {
  const { api } = useServices();
  const mode = useMode();
  return useQuery({ queryKey: keys.projects(mode), queryFn: () => api.projects(mode) });
}

export function useVisitStats() {
  const { api } = useServices();
  return useQuery({ queryKey: keys.visits, queryFn: api.visitStats, refetchInterval: 30_000 });
}

/** Polls one service's `/ready`. Errors (service down, CORS) surface as a "down" state. */
export function useHealth(service: ServiceId, intervalMs = 5_000) {
  return useQuery({
    queryKey: keys.health(service),
    queryFn: () => fetchReadiness(service),
    refetchInterval: intervalMs,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

/**
 * Optimistic edit: the list shows the change at once; on failure the snapshot is restored.
 * Either way the list is refetched afterwards so it matches the catalog.
 */
export function useUpdateProject() {
  const { api } = useServices();
  const mode = useMode();
  const qc = useQueryClient();
  const key = keys.projects(mode);
  return useMutation({
    mutationFn: ({ slug, patch }: { slug: string; patch: ProjectPatch }) =>
      api.updateProject(mode, slug, patch),
    onMutate: async ({ slug, patch }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Project[]>(key);
      qc.setQueryData<Project[]>(key, (list) =>
        list?.map((p) => (p.slug === slug ? ({ ...p, ...patch } as Project) : p)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useDeleteProject() {
  const { api } = useServices();
  const mode = useMode();
  const qc = useQueryClient();
  const key = keys.projects(mode);
  return useMutation({
    mutationFn: (slug: string) => api.deleteProject(mode, slug),
    onMutate: async (slug) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Project[]>(key);
      qc.setQueryData<Project[]>(key, (list) => list?.filter((p) => p.slug !== slug));
      return { previous };
    },
    onError: (_err, _slug, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useCreateProject() {
  const { api } = useServices();
  const mode = useMode();
  const qc = useQueryClient();
  const key = keys.projects(mode);
  return useMutation({
    mutationFn: (input: ProjectInput) => api.createProject(mode, input),
    onSuccess: (created) => {
      qc.setQueryData<Project[]>(key, (list) => (list ? [created, ...list] : [created]));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
