/** Browser-facing service URLs (public values, inlined at build time from VITE_*). */
const trim = (u: string) => u.replace(/\/+$/, '');

export const config = {
  gatewayUrl: trim(import.meta.env.VITE_GATEWAY_URL ?? 'http://localhost:4000'),
  catalogUrl: trim(import.meta.env.VITE_CATALOG_URL ?? 'http://localhost:8000'),
  engineUrl: trim(import.meta.env.VITE_ENGINE_URL ?? 'http://localhost:8080'),
  webUrl: trim(import.meta.env.VITE_WEB_URL ?? 'http://localhost:3000'),
} as const;

export const SERVICES = [
  { id: 'gateway', label: 'Gateway', stack: 'Express 5 · TypeScript', url: config.gatewayUrl },
  { id: 'catalog', label: 'Catalog', stack: 'FastAPI · Python', url: config.catalogUrl },
  { id: 'engine', label: 'Engine', stack: 'Go · net/http', url: config.engineUrl },
] as const;
export type ServiceId = (typeof SERVICES)[number]['id'];
