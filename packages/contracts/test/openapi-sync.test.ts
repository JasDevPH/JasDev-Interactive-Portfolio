/**
 * Guards against drift between the OpenAPI specs (openapi/*.yaml) and the zod schemas (src/).
 * `pnpm test` bundles the specs to dist/*.json first (see package.json "bundle").
 */
import { beforeAll, describe, expect, it } from 'vitest';

import {
  ApiError,
  ContactRequest,
  AuthTokens,
  CacheInvalidation,
  LabDataCounts,
  RateLimitPing,
  TheftSimulation,
  Credentials,
  SecurityInspection,
  User,
  UserRole,
  BENCH_PRIMES_MAX_N,
  BenchResult,
  ERROR_CODES,
  HealthStatus,
  InboxInquiry,
  InboxMessage,
  InboxPerson,
  InboxReplyRequest,
  InboxReplyResponse,
  InboxThread,
  InboxThreadDetail,
  PaymentTimeline,
  SimulatedCheckoutResult,
  PaymentsConfig,
  PROJECT_CATEGORIES,
  PROJECT_OPTIONAL_KEYS,
  Order,
  Project,
  PublicOrder,
  ReadyStatus,
  SERVICE_NAMES,
  TIER_IDS,
  VisitStats,
} from '../src/index.ts';

type Schema = {
  enum?: string[];
  required?: string[];
  properties?: Record<string, Schema>;
  allOf?: Schema[];
  maximum?: number;
  $ref?: string;
};
type Spec = {
  components: { schemas: Record<string, Schema>; parameters?: Record<string, { schema: Schema }> };
};

const API_NAMES = ['gateway', 'catalog', 'engine'] as const;
const specs = {} as Record<(typeof API_NAMES)[number], Spec>;

beforeAll(async () => {
  for (const name of API_NAMES) {
    const path = `../dist/${name}.json`;
    const mod = (await import(/* @vite-ignore */ path, { with: { type: 'json' } })) as {
      default: Spec;
    };
    specs[name] = mod.default;
  }
});

const sorted = (xs: readonly string[]) => [...xs].sort();

/** Follows a local `#/components/schemas/<Name>` ref within the given spec. */
function deref(spec: Spec, schema: Schema): Schema {
  const name = schema.$ref?.match(/^#\/components\/schemas\/(.+)$/)?.[1];
  if (!name) return schema;
  const target = spec.components.schemas[name];
  if (!target) throw new Error(`unresolved $ref ${schema.$ref}`);
  return deref(spec, target);
}

/** Required keys of a schema, following $ref and allOf. */
function requiredKeys(schema: Schema, spec?: Spec): string[] {
  const s = spec ? deref(spec, schema) : schema;
  const own = s.required ?? [];
  const nested = (s.allOf ?? []).flatMap((x) => requiredKeys(x, spec));
  return sorted([...new Set([...own, ...nested])]);
}

/** Property names of a schema, following $ref and allOf. */
function propertyKeys(schema: Schema, spec?: Spec): string[] {
  const s = spec ? deref(spec, schema) : schema;
  const own = Object.keys(s.properties ?? {});
  const nested = (s.allOf ?? []).flatMap((x) => propertyKeys(x, spec));
  return sorted([...new Set([...own, ...nested])]);
}

describe.each(API_NAMES)('%s spec matches zod', (name) => {
  it('ErrorCode enum', () => {
    expect(sorted(specs[name].components.schemas.ErrorCode?.enum ?? [])).toEqual(
      sorted(ERROR_CODES),
    );
  });

  it('ServiceName enum', () => {
    expect(sorted(specs[name].components.schemas.ServiceName?.enum ?? [])).toEqual(
      sorted(SERVICE_NAMES),
    );
  });

  it('ApiError fields', () => {
    const error = specs[name].components.schemas.ApiError?.properties?.error;
    expect(requiredKeys(error ?? {})).toEqual(sorted(Object.keys(ApiError.shape.error.shape)));
  });

  it('BenchResult fields and n bound', () => {
    const s = specs[name].components.schemas.BenchResult ?? {};
    expect(requiredKeys(s)).toEqual(sorted(Object.keys(BenchResult.shape)));
    expect(s.properties?.n?.maximum).toBe(BENCH_PRIMES_MAX_N);
    expect(specs[name].components.parameters?.BenchN?.schema.maximum).toBe(BENCH_PRIMES_MAX_N);
  });

  it('Health and Ready fields', () => {
    const { HealthStatus: h, ReadyStatus: r } = specs[name].components.schemas;
    expect(requiredKeys(h ?? {})).toEqual(sorted(Object.keys(HealthStatus.shape)));
    expect(requiredKeys(r ?? {})).toEqual(sorted(Object.keys(ReadyStatus.shape)));
  });
});

describe('catalog spec matches zod', () => {
  it('ProjectCategory enum', () => {
    expect(sorted(specs.catalog.components.schemas.ProjectCategory?.enum ?? [])).toEqual(
      sorted(PROJECT_CATEGORIES),
    );
  });

  it('Project fields (required and allowed)', () => {
    const s = specs.catalog.components.schemas.Project ?? {};
    const zodKeys = sorted(Object.keys(Project.shape));
    const optional = new Set<string>(PROJECT_OPTIONAL_KEYS);
    expect(requiredKeys(s, specs.catalog)).toEqual(zodKeys.filter((k) => !optional.has(k)));
    expect(propertyKeys(s, specs.catalog)).toEqual(zodKeys);
  });
});

describe('gateway spec matches zod', () => {
  it('TierId enum', () => {
    expect(sorted(specs.gateway.components.schemas.TierId?.enum ?? [])).toEqual(sorted(TIER_IDS));
  });

  it.each([
    ['Credentials', Credentials.shape],
    ['AuthTokens', AuthTokens.shape],
    ['User', User.shape],
    ['SecurityInspection', SecurityInspection.shape],
    ['PaymentTimeline', PaymentTimeline.shape],
    ['PaymentsConfig', PaymentsConfig.shape],
    ['ContactRequest', ContactRequest.shape],
    ['LabDataCounts', LabDataCounts.shape],
    ['TheftSimulation', TheftSimulation.shape],
    ['RateLimitPing', RateLimitPing.shape],
    ['CacheInvalidation', CacheInvalidation.shape],
    ['Order', Order.shape],
    ['SimulatedCheckoutResult', SimulatedCheckoutResult.shape],
    ['InboxPerson', InboxPerson.shape],
    ['InboxThread', InboxThread.shape],
    ['InboxMessage', InboxMessage.shape],
    ['InboxInquiry', InboxInquiry.shape],
    ['InboxThreadDetail', InboxThreadDetail.shape],
    ['InboxReplyRequest', InboxReplyRequest.shape],
    ['InboxReplyResponse', InboxReplyResponse.shape],
  ] as const)('%s fields', (name, shape) => {
    const s = specs.gateway.components.schemas[name] ?? {};
    // Optional zod fields (e.g. the contact honeypot) are not required in OpenAPI.
    const required = Object.entries(shape)
      .filter(
        ([, field]) =>
          !(field as { safeParse: (v: unknown) => { success: boolean } }).safeParse(undefined)
            .success,
      )
      .map(([k]) => k);
    expect(requiredKeys(s)).toEqual(sorted(required));
    expect(propertyKeys(s)).toEqual(sorted(Object.keys(shape)));
  });

  it('User role enum', () => {
    const role = specs.gateway.components.schemas.User?.properties?.role;
    expect(sorted(role?.enum ?? [])).toEqual(sorted(UserRole.options));
  });

  it('PublicOrder fields', () => {
    const s = specs.gateway.components.schemas.PublicOrder ?? {};
    expect(requiredKeys(s)).toEqual(sorted(Object.keys(PublicOrder.shape)));
    expect(propertyKeys(s)).toEqual(sorted(Object.keys(PublicOrder.shape)));
  });
});

describe('engine spec matches zod', () => {
  it('VisitStats fields', () => {
    const s = specs.engine.components.schemas.VisitStats ?? {};
    expect(requiredKeys(s)).toEqual(sorted(Object.keys(VisitStats.shape)));
    expect(propertyKeys(s)).toEqual(sorted(Object.keys(VisitStats.shape)));
  });

  it('parses a live-shaped payload', () => {
    expect(
      VisitStats.parse({
        total: 2,
        last24h: 1,
        byDay: [{ date: '2026-10-10', count: 1 }],
        topPaths: [{ path: '/', count: 2 }],
      }).total,
    ).toBe(2);
  });
});

describe('admin endpoints', () => {
  type Op = { security?: Record<string, string[]>[] };
  const paths = (name: (typeof API_NAMES)[number]) =>
    (specs[name] as unknown as { paths: Record<string, Record<string, Op>> }).paths;

  it.each([
    ['get', '/admin/orders'],
    ['get', '/admin/projects'],
    ['post', '/admin/projects'],
    ['patch', '/admin/projects/{slug}'],
    ['delete', '/admin/projects/{slug}'],
  ])('gateway %s %s requires a bearer token', (method, path) => {
    expect(paths('gateway')[path]?.[method]?.security).toEqual([{ bearerAuth: [] }]);
  });

  it('catalog writes (including DELETE) require the service key', () => {
    const item = paths('catalog')['/projects/{slug}'];
    for (const method of ['patch', 'delete']) {
      expect(item?.[method]?.security).toEqual([{ serviceKey: [] }]);
    }
  });
});
