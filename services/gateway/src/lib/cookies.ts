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
 * secure), scoped to /auth so it is not sent with any other request.
 *
 * SameSite is Strict by default (never sent cross-site). Production on platform domains, where
 * the frontends and the API are different sites, uses `none` + Partitioned; CSRF is then still
 * blocked because the CORS allowlist rejects every other Origin with a 403.
 */
export type RefreshCookieConfig = {
  domain?: string | undefined;
  sameSite?: 'strict' | 'lax' | 'none';
  partitioned?: boolean;
};

export function refreshCookieOptions(c: RefreshCookieConfig = {}): CookieOptions {
  return {
    httpOnly: true,
    secure: true,
    sameSite: c.sameSite ?? 'strict',
    path: '/auth',
    ...(c.domain ? { domain: c.domain } : {}),
    ...(c.partitioned ? { partitioned: true } : {}),
  };
}
