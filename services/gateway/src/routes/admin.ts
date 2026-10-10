import { Order, ProjectInput, ProjectPatch, Slug, type Project } from '@jasdev/contracts';
import { desc } from 'drizzle-orm';
import { Router, type RequestHandler, type Response } from 'express';
import type { Logger } from 'pino';
import { z } from 'zod';

import type { Db } from '../db/client.ts';
import { orders } from '../db/schema.ts';
import { HttpError } from '../lib/errors.ts';
import { getRequestId } from '../middleware/requestContext.ts';

const OrdersQuery = z.strictObject({
  limit: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(500))
    .optional(),
});

type Deps = {
  db: Db;
  logger: Logger;
  /** requireAuth + requireRole('admin'). */
  adminOnly: RequestHandler[];
  catalogUrl: string;
  catalogServiceKey: string | undefined;
  /** Next.js on-demand revalidation endpoint, called after catalog writes. */
  webRevalidateUrl: string | undefined;
  webServiceKey: string | undefined;
};

function zodMessage(error: z.ZodError, fallback: string): string {
  const issue = error.issues[0];
  return `${issue?.path.join('.') || fallback}: ${issue?.message ?? 'invalid'}`;
}

/**
 * Admin API for the dashboard. Every route requires an admin access token. Project writes are
 * validated here (defense in depth), then forwarded to the catalog with the service key, which
 * never leaves the server side.
 */
export function adminRouter(d: Deps): Router {
  const router = Router();
  router.use('/admin', ...d.adminOnly);

  async function catalog(
    res: Response,
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: unknown }> {
    if (!d.catalogServiceKey)
      throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog link not configured');
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(`${d.catalogUrl}${path}`, {
        method,
        headers: {
          'X-Service-Key': d.catalogServiceKey,
          'X-Request-Id': getRequestId(res),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(5_000),
      });
    } catch (err) {
      d.logger.warn({ err: (err as Error).message, path }, 'catalog unreachable');
      throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog service unavailable');
    }
    const text = await upstream.text();
    return { status: upstream.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  /** Tell the website to drop its cached catalog data (fire-and-forget, logged). */
  function revalidateWeb(res: Response): void {
    if (!d.webRevalidateUrl || !d.webServiceKey) return;
    fetch(d.webRevalidateUrl, {
      method: 'POST',
      headers: { 'X-Web-Key': d.webServiceKey, 'X-Request-Id': getRequestId(res) },
      signal: AbortSignal.timeout(3_000),
    })
      .then((r) => {
        if (!r.ok) d.logger.warn({ status: r.status }, 'web revalidation refused');
      })
      .catch((err: unknown) => {
        d.logger.warn({ err: (err as Error).message }, 'web revalidation failed');
      });
  }

  /** Relay the catalog's answer (already in the standard error shape on failure). */
  function relay(res: Response, upstream: { status: number; body: unknown }, okStatus: number) {
    if (upstream.status >= 500) throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog service error');
    if (upstream.status === 401) {
      d.logger.error('catalog rejected the gateway service key');
      throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog link misconfigured');
    }
    if (upstream.status === okStatus) revalidateWeb(res);
    if (upstream.body === null) res.status(upstream.status).end();
    else res.status(upstream.status).json(upstream.body);
  }

  router.get('/admin/orders', async (req, res) => {
    const q = OrdersQuery.safeParse(req.query);
    if (!q.success) throw new HttpError('VALIDATION_ERROR', zodMessage(q.error, 'query'));
    const rows = await d.db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(q.data.limit ?? 200);
    const body: z.infer<typeof Order>[] = rows.map((r) => ({
      id: r.id,
      tier: r.tier as z.infer<typeof Order>['tier'],
      amountCents: r.amountCents,
      currency: r.currency,
      status: r.status,
      stripeSessionId: r.stripeSessionId,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
    res.setHeader('Cache-Control', 'no-store');
    res.json(body);
  });

  router.get('/admin/projects', async (_req, res) => {
    const items: Project[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 20; page++) {
      const qs: string = cursor ? `limit=50&cursor=${encodeURIComponent(cursor)}` : 'limit=50';
      const up = await catalog(res, 'GET', `/projects?${qs}`);
      if (up.status !== 200) throw new HttpError('SERVICE_UNAVAILABLE', 'Catalog service error');
      const list = up.body as { items: Project[]; nextCursor: string | null };
      items.push(...list.items);
      cursor = list.nextCursor;
      if (!cursor) break;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(items);
  });

  router.post('/admin/projects', async (req, res) => {
    const body = ProjectInput.safeParse(req.body);
    if (!body.success) throw new HttpError('VALIDATION_ERROR', zodMessage(body.error, 'body'));
    relay(res, await catalog(res, 'POST', '/projects', body.data), 201);
  });

  router.patch('/admin/projects/:slug', async (req, res) => {
    const slug = Slug.safeParse(req.params.slug);
    if (!slug.success) throw new HttpError('VALIDATION_ERROR', 'slug: invalid');
    const body = ProjectPatch.safeParse(req.body);
    if (!body.success) throw new HttpError('VALIDATION_ERROR', zodMessage(body.error, 'body'));
    relay(res, await catalog(res, 'PATCH', `/projects/${slug.data}`, body.data), 200);
  });

  router.delete('/admin/projects/:slug', async (req, res) => {
    const slug = Slug.safeParse(req.params.slug);
    if (!slug.success) throw new HttpError('VALIDATION_ERROR', 'slug: invalid');
    relay(res, await catalog(res, 'DELETE', `/projects/${slug.data}`), 204);
  });

  return router;
}
