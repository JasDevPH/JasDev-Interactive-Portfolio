import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    // Tests share the real compose Postgres/Redis; run files sequentially.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
