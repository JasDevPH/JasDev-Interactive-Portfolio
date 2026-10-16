import { InboxFolder, OrderStatus, ProjectCategory } from '@jasdev/contracts';
import { z } from 'zod';

/**
 * Typed URL search params. Bad or hand-edited values fall back to defaults (`.catch`) instead
 * of crashing the page, so any shared link renders.
 */
export const ORDER_SORT_KEYS = ['createdAt', 'amountCents', 'tier', 'status'] as const;
export type OrderSortKey = (typeof ORDER_SORT_KEYS)[number];

export const OrdersSearch = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: OrderStatus.optional().catch(undefined),
  sort: z.enum(ORDER_SORT_KEYS).default('createdAt').catch('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc').catch('desc'),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
});
export type OrdersSearch = z.output<typeof OrdersSearch>;

export const ProjectsSearch = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: ProjectCategory.optional().catch(undefined),
});
export type ProjectsSearch = z.output<typeof ProjectsSearch>;

export const InboxSearch = z.object({
  folder: InboxFolder.default('inbox').catch('inbox'),
  thread: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,100}$/)
    .optional()
    .catch(undefined),
});
export type InboxSearch = z.output<typeof InboxSearch>;

/** Where to go after login. Same-origin paths only (no `//evil.example` open redirects). */
export const LoginSearch = z.object({
  redirect: z
    .string()
    .max(200)
    .regex(/^\/(?![/\\])/, 'same-origin path only')
    .optional()
    .catch(undefined),
});
export type LoginSearch = z.output<typeof LoginSearch>;
