/**
 * Typed client for the catalog service. Server-side only: the catalog is an internal
 * service (WEB_CATALOG_URL) and is never called from the browser. Every response is
 * validated against the shared zod contracts, so a drifting API fails loudly here.
 */
import { Project, ProjectList, StackCount, type Project as ProjectT } from '@jasdev/contracts';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { connection } from 'next/server';
import { z } from 'zod';

const REVALIDATE_SECONDS = 60;
const MAX_PAGES = 10;

function baseUrl(): string {
  return (process.env.WEB_CATALOG_URL ?? 'http://localhost:8000').replace(/\/+$/, '');
}

async function getJson(path: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${baseUrl()}${path}`, {
    next: { revalidate: REVALIDATE_SECONDS, tags: ['catalog'] },
    signal: AbortSignal.timeout(5_000),
  });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

/**
 * If the catalog is unreachable while `next build` prerenders (e.g. inside `docker build`), do
 * not bake an empty catalog into the static page: opt the route into per-request rendering.
 * Call it from page render code (not generateStaticParams). At runtime it is a no-op.
 */
export async function avoidEmptyPrerender(): Promise<void> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) await connection();
}

export type CatalogResult<T> = { data: T; ok: true } | { data: T; ok: false };

/** All projects (follows cursors). Never throws: returns an empty list if the catalog is down. */
export async function getProjects(): Promise<CatalogResult<ProjectT[]>> {
  try {
    const items: ProjectT[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const qs: string = cursor ? `limit=50&cursor=${encodeURIComponent(cursor)}` : 'limit=50';
      const { status, body } = await getJson(`/projects?${qs}`);
      if (status !== 200) throw new Error(`catalog responded ${status}`);
      const list = ProjectList.parse(body);
      items.push(...list.items);
      cursor = list.nextCursor;
      if (!cursor) break;
    }
    return { data: items, ok: true };
  } catch (err) {
    console.error('catalog: getProjects failed', err instanceof Error ? err.message : err);
    return { data: [], ok: false };
  }
}

/** One project, `null` when it does not exist. Throws only if the catalog is unreachable. */
export async function getProject(slug: string): Promise<ProjectT | null> {
  let res: Awaited<ReturnType<typeof getJson>>;
  try {
    res = await getJson(`/projects/${encodeURIComponent(slug)}`);
  } catch (err) {
    await avoidEmptyPrerender();
    throw err;
  }
  const { status, body } = res;
  if (status === 404 || status === 400) return null;
  if (status !== 200) throw new Error(`catalog responded ${status}`);
  return Project.parse(body);
}

export async function getStacks(): Promise<z.infer<typeof StackCount>[]> {
  try {
    const { status, body } = await getJson('/stacks');
    if (status !== 200) return [];
    return z.array(StackCount).parse(body);
  } catch {
    return [];
  }
}
