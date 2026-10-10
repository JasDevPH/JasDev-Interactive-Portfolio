// Lighthouse CI: production build served by `next start`, audited with Playwright's Chromium.
// Budgets from the build plan: Performance >= 0.90, Accessibility >= 0.95.
const { chromium } = require('@playwright/test');

const PORT = 3200;

module.exports = {
  ci: {
    collect: {
      startServerCommand: `pnpm exec next start --port ${PORT}`,
      startServerReadyPattern: 'Ready',
      url: [`http://localhost:${PORT}/`, `http://localhost:${PORT}/projects`],
      numberOfRuns: 3,
      chromePath: chromium.executablePath(),
      settings: {
        preset: 'desktop',
        chromeFlags: '--headless=new --no-sandbox',
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 0.95 }],
        'categories:best-practices': ['warn', { minScore: 0.9 }],
        'categories:seo': ['warn', { minScore: 0.9 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci' },
  },
};
