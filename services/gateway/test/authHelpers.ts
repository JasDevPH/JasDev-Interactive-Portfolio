import { randomUUID } from 'node:crypto';

import type { Response } from 'supertest';

export const TEST_EMAIL_DOMAIN = 'example.test';
export const PASSWORD = 'correct-horse-battery-1';

export function uniqueEmail(): string {
  return `t-${randomUUID()}@${TEST_EMAIL_DOMAIN}`;
}

function setCookies(res: Response): string[] {
  const raw = res.headers['set-cookie'] as string[] | string | undefined;
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

/** The full Set-Cookie line for the refresh cookie, if any. */
export function refreshSetCookie(res: Response): string | undefined {
  return setCookies(res).find((c) => c.startsWith('refresh_token='));
}

/** `refresh_token=<value>` ready to send back in a Cookie header. */
export function refreshCookie(res: Response): string {
  const line = refreshSetCookie(res);
  if (!line) throw new Error('response did not set a refresh cookie');
  return line.split(';')[0] ?? '';
}

export function bearer(res: Response): string {
  return `Bearer ${(res.body as { accessToken: string }).accessToken}`;
}
