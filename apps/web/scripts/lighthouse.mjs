// Lighthouse budgets for the production build (run `pnpm build` first).
// Serves the build with `next start`, audits each URL 3 times with Playwright's Chromium using the
// desktop preset, keeps the median run (by performance score), writes its HTML/JSON report to
// .lighthouseci/, and fails if a budget is missed.
// Budgets from the build plan: Performance >= 0.90, Accessibility >= 0.95 (errors);
// Best Practices and SEO >= 0.90 are warnings.
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

import { chromium } from '@playwright/test';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';

const PORT = 3200;
const BASE = `http://localhost:${PORT}`;
const URLS = [`${BASE}/`, `${BASE}/projects`];
const RUNS = 3;
const OUT_DIR = path.resolve(import.meta.dirname, '..', '.lighthouseci');
const BUDGETS = {
  performance: { min: 0.9, level: 'error' },
  accessibility: { min: 0.95, level: 'error' },
  'best-practices': { min: 0.9, level: 'warn' },
  seo: { min: 0.9, level: 'warn' },
};

const require = createRequire(import.meta.url);

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not start at ${url}`);
}

async function audit(url) {
  const chrome = await chromeLauncher.launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-sandbox'],
  });
  try {
    const result = await lighthouse(
      url,
      { port: chrome.port, output: ['html', 'json'], logLevel: 'error' },
      desktopConfig,
    );
    if (!result) throw new Error(`no Lighthouse result for ${url}`);
    return result;
  } finally {
    await chrome.kill();
  }
}

const server = spawn(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'start', '--port', `${PORT}`],
  {
    cwd: path.resolve(import.meta.dirname, '..'),
    stdio: 'ignore',
  },
);

let failed = false;
try {
  await waitForServer(BASE);
  await mkdir(OUT_DIR, { recursive: true });

  for (const url of URLS) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await audit(url));
    runs.sort((a, b) => a.lhr.categories.performance.score - b.lhr.categories.performance.score);
    const median = runs[Math.floor(runs.length / 2)];

    const name = new URL(url).pathname.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home';
    const [html, json] = median.report;
    await writeFile(path.join(OUT_DIR, `${name}.html`), html);
    await writeFile(path.join(OUT_DIR, `${name}.json`), json);

    console.log(`\n${url} (median of ${RUNS})`);
    for (const [id, { min, level }] of Object.entries(BUDGETS)) {
      const score = median.lhr.categories[id]?.score ?? 0;
      const ok = score >= min;
      if (!ok && level === 'error') failed = true;
      const mark = ok ? 'pass' : level === 'error' ? 'FAIL' : 'warn';
      console.log(
        `  ${mark.padEnd(4)}  ${id.padEnd(15)} ${Math.round(score * 100)}  (budget ${min * 100})`,
      );
    }
  }
  console.log(`\nReports: ${OUT_DIR}`);
} finally {
  server.kill();
}

process.exit(failed ? 1 : 0);
