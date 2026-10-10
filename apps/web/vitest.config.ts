import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Component unit tests (jsdom). Playwright e2e specs live in ./e2e and are excluded.
export default defineConfig({
  // tsconfig says jsx: preserve (Next compiles JSX itself); tests need it transformed.
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
    css: false,
  },
});
