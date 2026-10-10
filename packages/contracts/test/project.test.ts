import { describe, expect, it } from 'vitest';

import {
  Project,
  ProjectInput,
  ProjectList,
  ProjectListQuery,
  ProjectPatch,
  StackCount,
} from '../src/index.ts';

const validInput = {
  title: 'FieldSync AI Construction ERP',
  slug: 'fieldsync-ai-erp',
  summary: 'Placeholder summary.',
  role: 'Full-stack developer',
  stack: ['Next.js', 'TypeScript', 'Postgres'],
  category: 'enterprise',
  year: 2025,
};

const validProject = {
  ...validInput,
  highlights: ['Offline-first sync'],
  metrics: [{ label: 'Users', value: '120' }],
  links: { live: 'https://example.com', repo: 'https://github.com/jasdev/x' },
  images: [{ src: '/img/fieldsync.png', alt: 'Dashboard' }],
  featured: true,
  id: '665f1c2e9b1e8a0012345678',
  createdAt: '2026-10-10T00:00:00.000Z',
  updatedAt: '2026-10-10T00:00:00.000Z',
};

describe('ProjectInput', () => {
  it('accepts minimal input and applies defaults', () => {
    const parsed = ProjectInput.parse(validInput);
    expect(parsed).toMatchObject({
      highlights: [],
      metrics: [],
      links: {},
      images: [],
      featured: false,
    });
  });

  it.each([
    ['uppercase slug', { slug: 'FieldSync' }],
    ['slug with spaces', { slug: 'field sync' }],
    ['slug with trailing dash', { slug: 'fieldsync-' }],
    ['empty stack', { stack: [] }],
    ['unknown category', { category: 'game' }],
    ['year too old', { year: 1999 }],
    ['non-integer year', { year: 2025.5 }],
    ['javascript: link', { links: { live: 'javascript:alert(1)' } }],
    ['unknown field', { owner: 'someone' }],
  ])('rejects %s', (_label, override) => {
    expect(ProjectInput.safeParse({ ...validInput, ...override }).success).toBe(false);
  });
});

describe('ProjectPatch', () => {
  it('accepts a partial update', () => {
    expect(ProjectPatch.parse({ featured: true })).toEqual({ featured: true });
  });

  it('rejects an empty patch, a slug change and unknown fields', () => {
    expect(ProjectPatch.safeParse({}).success).toBe(false);
    expect(ProjectPatch.safeParse({ slug: 'new-slug' }).success).toBe(false);
    expect(ProjectPatch.safeParse({ hacked: true }).success).toBe(false);
  });
});

describe('Project', () => {
  it('accepts a full catalog document', () => {
    expect(Project.parse(validProject)).toEqual(validProject);
  });

  it('rejects a bad timestamp or a missing id', () => {
    expect(Project.safeParse({ ...validProject, createdAt: 'yesterday' }).success).toBe(false);
    const { id: _id, ...noId } = validProject;
    expect(Project.safeParse(noId).success).toBe(false);
  });
});

describe('ProjectList / StackCount', () => {
  it('accepts a page with a cursor and the last page', () => {
    expect(ProjectList.safeParse({ items: [validProject], nextCursor: 'abc' }).success).toBe(true);
    expect(ProjectList.safeParse({ items: [], nextCursor: null }).success).toBe(true);
  });

  it('rejects a missing cursor field', () => {
    expect(ProjectList.safeParse({ items: [] }).success).toBe(false);
  });

  it('validates stack counts', () => {
    expect(StackCount.safeParse({ stack: 'Go', count: 3 }).success).toBe(true);
    expect(StackCount.safeParse({ stack: 'Go', count: -1 }).success).toBe(false);
  });
});

describe('ProjectListQuery', () => {
  it('parses filters, trims search and coerces limit', () => {
    expect(
      ProjectListQuery.parse({ stack: 'Go', category: 'saas', q: '  erp ', limit: '10' }),
    ).toEqual({ stack: 'Go', category: 'saas', q: 'erp', limit: 10 });
  });

  it.each([
    ['limit 0', { limit: '0' }],
    ['limit too large', { limit: '51' }],
    ['limit not a number', { limit: 'ten' }],
    ['blank search', { q: '   ' }],
    ['unknown category', { category: 'game' }],
    ['unknown param', { sort: 'desc' }],
  ])('rejects %s', (_label, query) => {
    expect(ProjectListQuery.safeParse(query).success).toBe(false);
  });
});
