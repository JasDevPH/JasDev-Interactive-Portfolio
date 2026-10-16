import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

// The monorepo keeps one .env at the root. Load it before Next reads process.env
// (existing variables win, so real deployment env is never overridden).
const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  // Shared zod schemas are published as TypeScript source.
  transpilePackages: ['@jasdev/contracts'],
  images: {
    // AVIF first (smaller than WebP at the same quality), WebP as the fallback.
    formats: ['image/avif', 'image/webp'],
    // 55 is used by the dimmed, greyscale hero portrait; 75 is the default elsewhere.
    qualities: [55, 75],
  },
  experimental: {
    // Inline the (small) stylesheet into the HTML: no render-blocking CSS request.
    inlineCss: true,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

/**
 * Source maps for Sentry: uploaded after the production build, then deleted from the output so
 * they are never served. Only when SENTRY_AUTH_TOKEN is set (Vercel production builds);
 * local and CI builds are untouched.
 */
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, {
      ...(process.env.SENTRY_ORG ? { org: process.env.SENTRY_ORG } : {}),
      project: process.env.SENTRY_PROJECT_WEB ?? 'portfolio-web',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      sourcemaps: { deleteSourcemapsAfterUpload: true },
      widenClientFileUpload: true,
      telemetry: false,
      silent: !process.env.CI,
    })
  : nextConfig;
