'use client';

import { Analytics as VercelAnalytics, type BeforeSendEvent } from '@vercel/analytics/next';

/** Drop query strings (search terms, filters) so only the page path is recorded. */
export function pathOnly(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url);
  url.search = '';
  return { ...event, url: url.toString() };
}

/**
 * Vercel Web Analytics: cookieless, no cross-site tracking, served from this domain
 * (/_vercel/insights), so no consent banner is needed. Inactive outside Vercel deployments.
 */
export function Analytics() {
  return <VercelAnalytics beforeSend={pathOnly} />;
}
