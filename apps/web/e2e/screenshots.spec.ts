import path from 'node:path';

import { expect, test } from '@playwright/test';

// Checkpoint screenshots of / and /projects in both themes (docs/screenshots/phase-8).
const outDir = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'docs',
  'screenshots',
  'phase-8',
);

for (const theme of ['light', 'dark'] as const) {
  for (const [name, url] of [
    ['home', '/'],
    ['projects', '/projects'],
  ] as const) {
    test(`screenshot ${name} (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(url);
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: path.join(outDir, `${name}-${theme}.png`), fullPage: true });
    });
  }
}
