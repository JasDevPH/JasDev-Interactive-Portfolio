// @vitest-environment node
import type { Project } from '@jasdev/contracts';
import { describe, expect, it } from 'vitest';

import { buildLlmsTxt } from '@/lib/llms';

const project = (slug: string, title: string): Project =>
  ({
    id: slug,
    slug,
    title,
    summary: `${title} summary.`,
    role: 'Full-stack developer',
    stack: ['Go', 'Next.js'],
    category: 'enterprise',
    highlights: [],
    metrics: [],
    links: {},
    images: [],
    featured: true,
    year: 2026,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  }) as Project;

describe('buildLlmsTxt', () => {
  const txt = buildLlmsTxt(
    [project('leave-tracker', 'Leave Tracker'), project('side-tool', 'Side Tool')],
    'https://example.test/',
  );

  it('is Markdown with exactly one H1 and a blockquote summary (llmstxt.org)', () => {
    expect(txt.startsWith('# Jay Arnon Sinahunon\n')).toBe(true);
    expect(txt.match(/^# /gm)).toHaveLength(1);
    expect(txt).toMatch(/^> .+/m);
  });

  it('lists featured case studies first, then the rest, with absolute links', () => {
    const featuredAt = txt.indexOf('[Leave Tracker](https://example.test/projects/leave-tracker)');
    const otherAt = txt.indexOf('[Side Tool](https://example.test/projects/side-tool)');
    expect(featuredAt).toBeGreaterThan(0);
    expect(otherAt).toBeGreaterThan(featuredAt);
    expect(txt).toContain('### More projects');
  });

  it('includes experience, skills, the Lab and contact details', () => {
    for (const s of ['## Experience', '## Skills', '## Live demos', '## Contact']) {
      expect(txt).toContain(s);
    }
    expect(txt).toContain('Creciendo Philippines');
    expect(txt).toContain('https://example.test/contact');
  });
});
