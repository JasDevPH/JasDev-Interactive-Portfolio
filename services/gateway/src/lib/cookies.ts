import type { CookieOptions } from 'express';

export const REFRESH_COOKIE = 'refresh_token';

/** Read one cookie from a Cookie header. Returns undefined if absent or malformed. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      return decodeURIComponent(raw) || undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Refresh cookie: HttpOnly (no JS access), Secure (HTTPS only; browsers treat localhost as
 * secure), SameSite=Strict (never sent cross-site, so no CSRF on /auth/refresh), and scoped to
 * /auth so it is not sent with any other request.
 */
export function refreshCookieOptions(domain: string | undefined): CookieOptions {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/auth',
    ...(domain ? { domain } : {}),
  };
}
