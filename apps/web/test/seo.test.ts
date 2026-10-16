// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { jsonLdScript, metaDescription, pageMetadata } from '@/lib/seo';

describe('metaDescription', () => {
  it('keeps short text and trims long text at a word boundary with an ellipsis', () => {
    expect(metaDescription('Short and sweet.')).toBe('Short and sweet.');
    const long = 'word '.repeat(60);
    const out = metaDescription(long);
    expect(out.length).toBeLessThanOrEqual(158);
    expect(out.endsWith('word…')).toBe(true);
  });

  it('does not leave trailing punctuation before the ellipsis', () => {
    const text = `${'a'.repeat(150)} bb, ${'c'.repeat(20)}`;
    expect(metaDescription(text)).toMatch(/b…$/);
  });
});

describe('pageMetadata', () => {
  it('gives each page its own canonical, social title and preview image', () => {
    const m = pageMetadata({ title: 'Work', description: 'Case studies.', path: '/projects' });
    expect(m.alternates?.canonical).toBe('/projects');
    expect(m.openGraph).toMatchObject({
      title: 'Work · Jay Arnon Sinahunon',
      url: '/projects',
      images: [{ url: '/opengraph-image' }],
    });
    expect(m.twitter).toMatchObject({ card: 'summary_large_image' });
  });
});

describe('jsonLdScript', () => {
  it('escapes < so data can never close the script tag', () => {
    expect(jsonLdScript({ x: '</script>' }).__html).not.toContain('</script>');
  });
});
