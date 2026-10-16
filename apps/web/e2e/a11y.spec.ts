import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Automated WCAG 2.2 A/AA checks (axe-core) on every page, at desktop and phone widths.
// axe finds roughly half of real accessibility issues; keyboard paths are covered in lab.spec.
const PAGES = [
  '/',
  '/projects',
  '/projects/cortex-path',
  '/about',
  '/contact',
  '/lab',
  '/does-not-exist',
];

for (const width of [1280, 390]) {
  test.describe(`axe at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const path of PAGES) {
      test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(path);
        // Not networkidle: the home page and the Lab poll live service status.
        await page.waitForLoadState('load');
        await page.waitForTimeout(500); // hydration and first data
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          // The Turnstile widget is Cloudflare's cross-origin iframe, outside this site's control.
          .exclude('[data-testid="turnstile"]')
          .analyze();
        const summary = results.violations.map(
          (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        );
        expect(summary, summary.join('\n')).toEqual([]);
      });
    }
  });
}
