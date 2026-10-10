import type { Project } from '@jasdev/contracts';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { GW, makeProject } from '@/mocks/handlers';
import { server } from '@/test/setup';
import { makeServices } from '@/test/utils';

import { config } from './config';
import {
  keys,
  useDeleteProject,
  useHealth,
  useOrders,
  useProjects,
  useUpdateProject,
} from './queries';

const serverError = () =>
  HttpResponse.json(
    {
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Catalog service unavailable',
        requestId: 'r',
      },
    },
    { status: 503 },
  );

async function adminServices() {
  const s = makeServices();
  await s.auth.login('admin@example.test', 'correct horse battery');
  return s;
}

/** Lets a test hold a response open, to observe the optimistic state before it settles. */
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((r) => (open = r));
  return { open, opened };
}

describe('project mutations (optimistic)', () => {
  it('shows an edit immediately and keeps it when the server agrees', async () => {
    const g = gate();
    server.use(
      http.patch(`${GW}/admin/projects/project-1`, async ({ request }) => {
        await g.opened;
        const patch = (await request.json()) as Partial<Project>;
        return HttpResponse.json(makeProject(1, patch));
      }),
    );
    const s = await adminServices();
    const { result } = renderHook(() => ({ list: useProjects(), update: useUpdateProject() }), {
      wrapper: s.wrapper,
    });
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));

    act(() => result.current.update.mutate({ slug: 'project-1', patch: { title: 'Renamed' } }));
    await waitFor(() => expect(result.current.list.data?.[0]?.title).toBe('Renamed'));
    expect(result.current.update.isPending).toBe(true); // still waiting on the server

    server.use(
      http.get(`${GW}/admin/projects`, () =>
        HttpResponse.json([makeProject(1, { title: 'Renamed' }), makeProject(2)]),
      ),
    );
    g.open();
    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
    expect(result.current.list.data?.[0]?.title).toBe('Renamed');
  });

  it('rolls an edit back when the server fails', async () => {
    const g = gate();
    server.use(
      http.patch(`${GW}/admin/projects/project-1`, async () => {
        await g.opened;
        return serverError();
      }),
    );
    const s = await adminServices();
    const { result } = renderHook(() => ({ list: useProjects(), update: useUpdateProject() }), {
      wrapper: s.wrapper,
    });
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));

    act(() => result.current.update.mutate({ slug: 'project-1', patch: { title: 'Doomed' } }));
    await waitFor(() => expect(result.current.list.data?.[0]?.title).toBe('Doomed'));
    g.open();
    await waitFor(() => expect(result.current.update.isError).toBe(true));
    expect(result.current.list.data?.[0]?.title).toBe('Project 1');
    expect(result.current.update.error?.message).toBe('Catalog service unavailable');
  });

  it('removes a deleted project at once and restores it if the delete fails', async () => {
    const g = gate();
    server.use(
      http.delete(`${GW}/admin/projects/project-2`, async () => {
        await g.opened;
        return serverError();
      }),
    );
    const s = await adminServices();
    const { result } = renderHook(() => ({ list: useProjects(), remove: useDeleteProject() }), {
      wrapper: s.wrapper,
    });
    await waitFor(() => expect(result.current.list.data).toHaveLength(2));

    act(() => result.current.remove.mutate('project-2'));
    await waitFor(() =>
      expect(result.current.list.data?.map((p) => p.slug)).toEqual(['project-1']),
    );
    g.open();
    await waitFor(() => expect(result.current.remove.isError).toBe(true));
    expect(result.current.list.data?.map((p) => p.slug)).toEqual(['project-1', 'project-2']);
  });

  it('demo mode cannot write, even if the UI were bypassed', async () => {
    let called = false;
    server.use(
      http.patch(`${GW}/admin/projects/:slug`, () => {
        called = true;
        return HttpResponse.json({});
      }),
    );
    const s = makeServices();
    s.auth.enterDemo();
    s.queryClient.setQueryData(keys.projects('demo'), [makeProject(1)]);
    const { result } = renderHook(() => useUpdateProject(), { wrapper: s.wrapper });
    act(() => result.current.mutate({ slug: 'project-1', patch: { featured: true } }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('Demo mode is read-only.');
    expect(called).toBe(false);
    expect(s.queryClient.getQueryData<Project[]>(keys.projects('demo'))?.[0]?.featured).toBe(false);
  });
});

describe('read queries per mode', () => {
  it('admin orders come from the gateway admin API', async () => {
    const s = await adminServices();
    const { result } = renderHook(() => useOrders(), { wrapper: s.wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(23));
    expect(result.current.data?.[0]?.stripeSessionId).toMatch(/^cs_test_sim/);
  });

  it('demo orders use the public anonymized feed (no session ids)', async () => {
    server.use(
      http.get(`${GW}/payments/orders/recent`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('limit')).toBe('50');
        expect(request.headers.get('authorization')).toBeNull();
        return HttpResponse.json([
          {
            tier: 'coffee',
            amountCents: 500,
            currency: 'usd',
            status: 'paid',
            createdAt: new Date().toISOString(),
          },
        ]);
      }),
    );
    const s = makeServices();
    s.auth.enterDemo();
    const { result } = renderHook(() => useOrders(), { wrapper: s.wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(result.current.data?.[0]?.stripeSessionId).toBeNull();
  });

  it('demo projects follow the public catalog cursor across pages', async () => {
    server.use(
      http.get(`${config.catalogUrl}/projects`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        return HttpResponse.json(
          cursor
            ? { items: [makeProject(3)], nextCursor: null }
            : { items: [makeProject(1), makeProject(2)], nextCursor: 'next-page' },
        );
      }),
    );
    const s = makeServices();
    s.auth.enterDemo();
    const { result } = renderHook(() => useProjects(), { wrapper: s.wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(3));
  });
});

describe('useHealth', () => {
  it('polls /ready and reports latency', async () => {
    let calls = 0;
    server.use(
      http.get(`${config.engineUrl}/ready`, () => {
        calls++;
        return HttpResponse.json({
          status: 'ok',
          service: 'engine',
          checks: { postgres: 'ok', redis: 'ok' },
        });
      }),
    );
    const s = makeServices();
    const { result } = renderHook(() => useHealth('engine', 40), { wrapper: s.wrapper });
    await waitFor(() => expect(result.current.data?.status).toBe('ok'));
    await waitFor(() => expect(calls).toBeGreaterThanOrEqual(3), { timeout: 2000 });
    expect(result.current.data?.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('a 503 is "unavailable" with the failing dependency, not an error', async () => {
    server.use(
      http.get(`${config.catalogUrl}/ready`, () =>
        HttpResponse.json(
          { status: 'unavailable', service: 'catalog', checks: { mongo: 'fail', redis: 'ok' } },
          { status: 503 },
        ),
      ),
    );
    const s = makeServices();
    const { result } = renderHook(() => useHealth('catalog', 10_000), { wrapper: s.wrapper });
    await waitFor(() => expect(result.current.data?.status).toBe('unavailable'));
    expect(result.current.data?.checks.mongo).toBe('fail');
    expect(result.current.data?.httpStatus).toBe(503);
  });

  it('an unreachable service is an error (shown as down)', async () => {
    server.use(http.get(`${config.gatewayUrl}/ready`, () => HttpResponse.error()));
    const s = makeServices();
    const { result } = renderHook(() => useHealth('gateway', 10_000), { wrapper: s.wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
