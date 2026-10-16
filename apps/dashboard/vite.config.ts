import { fileURLToPath } from 'node:url';

import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Source maps for Sentry: generated hidden (no sourceMappingURL comment), uploaded, then deleted
// from dist so they are never served. Only when SENTRY_AUTH_TOKEN is set (Vercel production).
const sentryUpload = Boolean(process.env.SENTRY_AUTH_TOKEN);

// Port 5173 is the dashboard origin the services allow via CORS_ORIGINS.
export default defineConfig({
  // One .env at the monorepo root; only VITE_* values reach the browser bundle.
  envDir: '../..',
  plugins: [
    // Must run before the React plugin: generates src/routeTree.gen.ts from src/routes.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    ...(sentryUpload
      ? sentryVitePlugin({
          ...(process.env.SENTRY_ORG ? { org: process.env.SENTRY_ORG } : {}),
          project: process.env.SENTRY_PROJECT_DASHBOARD ?? 'portfolio-dashboard',
          authToken: process.env.SENTRY_AUTH_TOKEN,
          sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
          telemetry: false,
        })
      : []),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  build: { target: 'es2023', sourcemap: sentryUpload ? 'hidden' : false },
});
