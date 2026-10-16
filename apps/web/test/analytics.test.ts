import { describe, expect, it } from 'vitest';

import { pathOnly } from '@/components/analytics';

describe('analytics beforeSend', () => {
  it('records only the page path, dropping search terms and filters', () => {
    const out = pathOnly({
      type: 'pageview',
      url: 'https://example.com/projects?q=payroll&stack=Go',
    });
    expect(out.url).toBe('https://example.com/projects');
  });

  it('leaves clean URLs untouched', () => {
    expect(pathOnly({ type: 'pageview', url: 'https://example.com/lab#payments' }).url).toBe(
      'https://example.com/lab#payments',
    );
  });
});
