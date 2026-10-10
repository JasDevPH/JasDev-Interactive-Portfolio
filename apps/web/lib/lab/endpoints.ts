/** Browser-facing service URLs for the Lab (public values, inlined at build time). */
const trim = (u: string) => u.replace(/\/+$/, '');

export const endpoints = {
  gateway: trim(process.env.NEXT_PUBLIC_GATEWAY_URL ?? 'http://localhost:4000'),
  catalog: trim(process.env.NEXT_PUBLIC_CATALOG_URL ?? 'http://localhost:8000'),
  engine: trim(process.env.NEXT_PUBLIC_ENGINE_URL ?? 'http://localhost:8080'),
  dashboard: trim(process.env.NEXT_PUBLIC_DASHBOARD_URL ?? 'http://localhost:5173'),
} as const;
