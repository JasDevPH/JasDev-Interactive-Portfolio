import type { Order, Project, User } from '@jasdev/contracts';
import { http, HttpResponse } from 'msw';

import { config } from '@/lib/config';

export const GW = config.gatewayUrl;

const iso = (day: number) => new Date(Date.UTC(2026, 9, day, 12)).toISOString();

export function makeProject(i: number, over: Partial<Project> = {}): Project {
  return {
    id: `p${i}`,
    slug: `project-${i}`,
    title: `Project ${i}`,
    summary: `Summary ${i}`,
    role: 'Developer',
    stack: ['TypeScript'],
    category: 'web',
    highlights: [],
    metrics: [],
    links: {},
    images: [],
    featured: false,
    year: 2026,
    createdAt: iso(1),
    updatedAt: iso(1),
    ...over,
  };
}

const TIERS = ['coffee', 'lunch', 'sponsor'] as const;
const AMOUNTS = { coffee: 500, lunch: 1500, sponsor: 5000 } as const;
const STATUSES = ['paid', 'pending', 'failed'] as const;

/** 23 orders: enough for three pages of 10. */
export const orders: Order[] = Array.from({ length: 23 }, (_, i) => {
  const tier = TIERS[i % 3]!;
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    tier,
    amountCents: AMOUNTS[tier],
    currency: 'usd',
    status: STATUSES[i % 3 === 0 ? 0 : i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1]!,
    stripeSessionId: `cs_test_sim${String(i).padStart(24, '0')}`,
    createdAt: iso(1 + (i % 28)),
    updatedAt: iso(1 + (i % 28)),
  };
});

export const admin: User = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin@example.test',
  role: 'admin',
  createdAt: iso(1),
};

export const tokens = (n = 1) => ({
  accessToken: `access-${n}`,
  tokenType: 'Bearer',
  expiresIn: 900,
});

export const unauthorized = () =>
  HttpResponse.json(
    { error: { code: 'UNAUTHORIZED', message: 'Missing or invalid token', requestId: 'r1' } },
    { status: 401 },
  );

/** Default happy-path handlers; tests override with server.use(...). */
export const handlers = [
  http.post(`${GW}/auth/login`, () => HttpResponse.json(tokens(1))),
  http.post(`${GW}/auth/refresh`, () => unauthorized()),
  http.post(`${GW}/auth/logout`, () => new HttpResponse(null, { status: 204 })),
  http.get(`${GW}/auth/me`, () => HttpResponse.json(admin)),
  http.get(`${GW}/admin/orders`, () => HttpResponse.json(orders)),
  http.get(`${GW}/admin/projects`, () => HttpResponse.json([makeProject(1), makeProject(2)])),
];
