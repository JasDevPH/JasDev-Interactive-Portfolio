/**
 * Typed client for the catalog service. Server-side only: the catalog is an internal
 * service (WEB_CATALOG_URL) and is never called from the browser. Every response is
 * validated against the shared zod contracts, so a drifting API fails loudly here.
 */
import { Project, ProjectList, StackCount, type Project as ProjectT } from '@jasdev/contracts';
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
    console.error('catalog: getProjects failed', err);
    return { data: [], ok: false };
  }
}

/** One project, `null` when it does not exist. Throws only if the catalog is unreachable. */
export async function getProject(slug: string): Promise<ProjectT | null> {
  const { status, body } = await getJson(`/projects/${encodeURIComponent(slug)}`);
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
