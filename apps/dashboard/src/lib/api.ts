import {
  InboxReplyResponse,
  InboxThread,
  InboxThreadDetail,
  Order,
  Project,
  ProjectList,
  PublicOrder,
  ReadyStatus,
  VisitStats,
  type InboxFolder,
  type InboxThreadPatch,
  type ProjectInput,
  type ProjectPatch,
} from '@jasdev/contracts';
import { z } from 'zod';

import { ApiRequestError, type AuthClient, type Mode } from './auth';
import { config, type ServiceId, SERVICES } from './config';
import { demoThread, demoThreads } from './demo-inbox';

/** A row of the orders table. Demo mode shows the public anonymized feed (no ids). */
export type OrderRow = Omit<Order, 'id' | 'stripeSessionId' | 'updatedAt'> & {
  id: string;
  stripeSessionId: string | null;
};

async function json<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  if (!res.ok) throw await ApiRequestError.from(res);
  return schema.parse(await res.json());
}

function demoWrite(): never {
  throw new ApiRequestError(403, 'DEMO_READ_ONLY', 'Demo mode is read-only.');
}

/** Typed API calls. Admin reads go through the gateway; demo reads use public endpoints only. */
export function createApi(auth: AuthClient) {
  return {
    async orders(mode: Mode): Promise<OrderRow[]> {
      if (mode === 'admin') {
        const rows = await json(await auth.fetch('/admin/orders?limit=500'), z.array(Order));
        return rows.map(({ updatedAt: _u, ...o }) => o);
      }
      const res = await fetch(`${config.gatewayUrl}/payments/orders/recent?limit=50`);
      const rows = await json(res, z.array(PublicOrder));
      return rows.map((o, i) => ({ ...o, id: `demo-${i}`, stripeSessionId: null }));
    },

    async projects(mode: Mode): Promise<Project[]> {
      if (mode === 'admin') return json(await auth.fetch('/admin/projects'), z.array(Project));
      const items: Project[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < 20; page++) {
        const qs: string = cursor ? `limit=50&cursor=${encodeURIComponent(cursor)}` : 'limit=50';
        const list = await json(await fetch(`${config.catalogUrl}/projects?${qs}`), ProjectList);
        items.push(...list.items);
        cursor = list.nextCursor;
        if (!cursor) break;
      }
      return items;
    },

    async createProject(mode: Mode, input: ProjectInput): Promise<Project> {
      if (mode !== 'admin') demoWrite();
      const res = await auth.fetch('/admin/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      return json(res, Project);
    },

    async updateProject(mode: Mode, slug: string, patch: ProjectPatch): Promise<Project> {
      if (mode !== 'admin') demoWrite();
      const res = await auth.fetch(`/admin/projects/${encodeURIComponent(slug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      return json(res, Project);
    },

    async deleteProject(mode: Mode, slug: string): Promise<void> {
      if (mode !== 'admin') demoWrite();
      const res = await auth.fetch(`/admin/projects/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await ApiRequestError.from(res);
    },

    async inboxThreads(mode: Mode, folder: InboxFolder): Promise<InboxThread[]> {
      if (mode !== 'admin') return demoThreads(folder);
      const res = await auth.fetch(`/admin/inbox?folder=${folder}`);
      return json(res, z.array(InboxThread));
    },

    async inboxThread(mode: Mode, id: string): Promise<InboxThreadDetail> {
      if (mode !== 'admin') {
        const demo = demoThread(id);
        if (!demo) throw new ApiRequestError(404, 'NOT_FOUND', 'No such conversation');
        return demo;
      }
      return json(await auth.fetch(`/admin/inbox/${encodeURIComponent(id)}`), InboxThreadDetail);
    },

    async replyToThread(mode: Mode, id: string, text: string): Promise<{ id: string }> {
      if (mode !== 'admin') demoWrite();
      const res = await auth.fetch(`/admin/inbox/${encodeURIComponent(id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      return json(res, InboxReplyResponse);
    },

    async updateThread(mode: Mode, id: string, patch: InboxThreadPatch): Promise<void> {
      if (mode !== 'admin') demoWrite();
      const res = await auth.fetch(`/admin/inbox/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw await ApiRequestError.from(res);
    },

    visitStats: async (): Promise<VisitStats> =>
      json(await fetch(`${config.engineUrl}/stats/visits`), VisitStats),
  };
}
export type Api = ReturnType<typeof createApi>;

export type Readiness = ReadyStatus & { latencyMs: number; httpStatus: number };

/** `GET /ready` of one service. 503 still carries a ReadyStatus body (a failing dependency). */
export async function fetchReadiness(service: ServiceId): Promise<Readiness> {
  const url = SERVICES.find((s) => s.id === service)?.url ?? '';
  const started = performance.now();
  const res = await fetch(`${url}/ready`, { cache: 'no-store' });
  const latencyMs = Math.round(performance.now() - started);
  const body = ReadyStatus.safeParse(await res.json().catch(() => null));
  if (!body.success) throw new ApiRequestError(res.status, 'BAD_READY', 'Unexpected /ready body');
  return { ...body.data, latencyMs, httpStatus: res.status };
}
