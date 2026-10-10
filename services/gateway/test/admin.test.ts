import { randomUUID } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { ApiError, Order, Project } from '@jasdev/contracts';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { hashPassword } from '../src/lib/password.ts';
import { PASSWORD, uniqueEmail } from './authHelpers.ts';
import { makeTestApp, type TestContext } from './helpers.ts';

const WEB_KEY = 'web-service-key-for-tests-0123456789abcdef';

// Stand-in for the Next.js revalidation endpoint.
const hits: IncomingHttpHeaders[] = [];
let web: Server;
let webUrl = '';

let ctx: TestContext;
let adminToken = '';
let demoToken = '';
const slugs: string[] = [];

async function login(email: string) {
  const res = await request(ctx.app).post('/auth/login').send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body.accessToken as string;
}

beforeAll(async () => {
  web = createServer((req, res) => {
    hits.push(req.headers);
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"revalidated":true}');
  });
  await new Promise<void>((r) => web.listen(0, '127.0.0.1', () => r()));
  webUrl = `http://127.0.0.1:${(web.address() as AddressInfo).port}/api/revalidate`;

  ctx = await makeTestApp({
    rateLimitMax: 10_000,
    webServiceKey: WEB_KEY,
    webRevalidateUrl: webUrl,
  });

  const adminEmail = uniqueEmail();
  await ctx.pool.query(`INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')`, [
    adminEmail,
    await hashPassword(PASSWORD),
  ]);
  adminToken = await login(adminEmail);

  const demoEmail = uniqueEmail();
  await request(ctx.app).post('/auth/register').send({ email: demoEmail, password: PASSWORD });
  demoToken = await login(demoEmail);
});

afterAll(async () => {
  for (const slug of slugs) {
    await request(ctx.app)
      .delete(`/admin/projects/${slug}`)
      .set('Authorization', `Bearer ${adminToken}`);
  }
  await ctx.pool.query(`DELETE FROM users WHERE email LIKE 't-%@example.test'`);
  await ctx.close();
  await new Promise<void>((r) => web.close(() => r()));
});

const asAdmin = (r: request.Test) => r.set('Authorization', `Bearer ${adminToken}`);

describe('admin access control', () => {
  it.each(['/admin/orders', '/admin/projects'])('%s: 401 without a token', async (path) => {
    expect((await request(ctx.app).get(path)).status).toBe(401);
  });

  it.each(['/admin/orders', '/admin/projects'])('%s: 403 for a demo user', async (path) => {
    const res = await request(ctx.app).get(path).set('Authorization', `Bearer ${demoToken}`);
    expect(res.status).toBe(403);
    expect(ApiError.parse(res.body).error.code).toBe('FORBIDDEN');
  });

  it('403 for demo users on writes too', async () => {
    const res = await request(ctx.app)
      .patch('/admin/projects/synvora')
      .set('Authorization', `Bearer ${demoToken}`)
      .send({ featured: true });
    expect(res.status).toBe(403);
  });
});

describe('GET /admin/orders', () => {
  it('returns full orders (not the anonymized feed) for admins', async () => {
    const res = await asAdmin(request(ctx.app).get('/admin/orders?limit=50'));
    expect(res.status).toBe(200);
    z.array(Order).parse(res.body);
  });

  it('validates the limit', async () => {
    expect((await asAdmin(request(ctx.app).get('/admin/orders?limit=501'))).status).toBe(400);
  });
});

describe('admin project CRUD (gateway -> catalog with service key)', () => {
  it('lists, creates, updates and deletes; each write revalidates the website', async () => {
    const slug = `admin-e2e-${randomUUID().slice(0, 8)}`;
    slugs.push(slug);
    const before = hits.length;

    const created = await asAdmin(request(ctx.app).post('/admin/projects')).send({
      title: 'Admin test project',
      slug,
      summary: 'Created through the gateway admin API.',
      role: 'Developer',
      stack: ['TypeScript'],
      category: 'web',
      year: 2026,
    });
    expect(created.status).toBe(201);
    expect(Project.parse(created.body).slug).toBe(slug);

    const list = await asAdmin(request(ctx.app).get('/admin/projects'));
    expect(list.status).toBe(200);
    expect(
      z
        .array(Project)
        .parse(list.body)
        .map((p) => p.slug),
    ).toContain(slug);

    const patched = await asAdmin(request(ctx.app).patch(`/admin/projects/${slug}`)).send({
      title: 'Renamed by admin',
    });
    expect(patched.status).toBe(200);
    expect(patched.body.title).toBe('Renamed by admin');

    const deleted = await asAdmin(request(ctx.app).delete(`/admin/projects/${slug}`));
    expect(deleted.status).toBe(204);
    const gone = await asAdmin(request(ctx.app).patch(`/admin/projects/${slug}`)).send({
      featured: true,
    });
    expect(gone.status).toBe(404);

    await new Promise((r) => setTimeout(r, 200)); // revalidation is fire-and-forget
    expect(hits.length - before).toBe(3);
    expect(hits.at(-1)?.['x-web-key']).toBe(WEB_KEY);
  });

  it('rejects invalid input at the gateway without calling the catalog', async () => {
    const before = hits.length;
    const badSlug = await asAdmin(request(ctx.app).patch('/admin/projects/Not_A_Slug')).send({
      featured: true,
    });
    expect(badSlug.status).toBe(400);
    const badBody = await asAdmin(request(ctx.app).post('/admin/projects')).send({
      title: 'x',
      amount: 1,
    });
    expect(badBody.status).toBe(400);
    const emptyPatch = await asAdmin(request(ctx.app).patch('/admin/projects/synvora')).send({});
    expect(emptyPatch.status).toBe(400);
    expect(hits.length).toBe(before);
  });

  it('relays catalog conflicts (duplicate slug -> 409) and does not revalidate', async () => {
    const slug = `admin-dup-${randomUUID().slice(0, 8)}`;
    slugs.push(slug);
    const input = {
      title: 'Dup',
      slug,
      summary: 'Duplicate slug.',
      role: 'Developer',
      stack: ['TS'],
      category: 'web',
      year: 2026,
    };
    expect((await asAdmin(request(ctx.app).post('/admin/projects')).send(input)).status).toBe(201);
    await new Promise((r) => setTimeout(r, 100)); // let the create's revalidation land
    const before = hits.length;
    const dup = await asAdmin(request(ctx.app).post('/admin/projects')).send(input);
    expect(dup.status).toBe(409);
    expect(ApiError.parse(dup.body).error.code).toBe('CONFLICT');
    expect(hits.length).toBe(before);
  });

  it('503 when the catalog is unreachable', async () => {
    const down = await makeTestApp({ catalog: { url: 'http://127.0.0.1:1' } });
    try {
      const email = uniqueEmail();
      await down.pool.query(
        `INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')`,
        [email, await hashPassword(PASSWORD)],
      );
      const login = await request(down.app).post('/auth/login').send({ email, password: PASSWORD });
      const res = await request(down.app)
        .get('/admin/projects')
        .set('Authorization', `Bearer ${login.body.accessToken as string}`);
      expect(res.status).toBe(503);
    } finally {
      await down.close();
    }
  });
});
