import type { SecurityInspection } from '@jasdev/contracts';
import { Router, type RequestHandler } from 'express';

import { getAuth } from '../middleware/requireAuth.ts';

/** Security headers the Lab checklist shows; true when present on this very response. */
export const INSPECTED_SECURITY_HEADERS = [
  'content-security-policy',
  'strict-transport-security',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'cross-origin-opener-policy',
  'cross-origin-resource-policy',
  'origin-agent-cluster',
  'x-dns-prefetch-control',
  'x-permitted-cross-domain-policies',
  'x-xss-protection',
] as const;

export function labRouter({ requireAuth }: { requireAuth: RequestHandler }): Router {
  const router = Router();

  router.get('/lab/security/inspect', requireAuth, (_req, res) => {
    const claims = getAuth(res);
    const now = Math.floor(Date.now() / 1000);
    const securityHeaders = Object.fromEntries(
      INSPECTED_SECURITY_HEADERS.map((h) => [h, res.hasHeader(h)]),
    );
    const body: SecurityInspection = {
      claims,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
      secondsRemaining: Math.max(0, claims.exp - now),
      familyId: claims.fam,
      securityHeaders,
    };
    res.setHeader('Cache-Control', 'no-store');
    res.json(body);
  });

  return router;
}
