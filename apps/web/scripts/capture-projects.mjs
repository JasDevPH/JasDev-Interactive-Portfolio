// Captures screenshots of the live client/personal projects shown on /projects.
//
//   node scripts/capture-projects.mjs            (all projects)
//   node scripts/capture-projects.mjs leave-tracker   (one project)
//
// For every page it writes, under public/projects/<slug>/:
//   <page>.jpg          1440x900 desktop viewport (used in the site's gallery)
//   <page>-mobile.jpg   390x844 phone viewport (2x)
// and a full-page desktop capture for the write-ups under docs/projects/<slug>/<page>-full.jpg.
// Public pages are captured signed out. A project that publishes demo accounts (LendLite) is
// also captured signed in with those accounts, read-only: pages are only viewed, no form that
// changes data is submitted, and no accounts are created on the live apps.
import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { chromium, devices } from '@playwright/test';

import { writePhoneShots } from './phone-shots.mjs';

const PUBLIC_DIR = path.resolve(import.meta.dirname, '..', 'public', 'projects');
const DOCS_DIR = path.resolve(import.meta.dirname, '..', '..', '..', 'docs', 'projects');

/** @type {{slug: string, base: string, demo?: Record<string, {email: string, password: string}>, pages: {name: string, path: string, as?: string, action?: (page: import('@playwright/test').Page) => Promise<void>}[]}[]} */
const PROJECTS = [
  {
    slug: 'cortex-path',
    base: 'https://cortex-path.up.railway.app',
    pages: [
      { name: 'landing', path: '/' },
      { name: 'auth', path: '/auth' },
    ],
  },
  {
    slug: 'black-fox-inspection',
    base: 'https://black-fox-inspection-staging.vercel.app',
    pages: [
      { name: 'home', path: '/' },
      { name: 'services', path: '/services' },
      { name: 'about', path: '/about' },
      { name: 'gallery', path: '/gallery' },
      { name: 'contact', path: '/contact' },
      {
        name: 'booking',
        path: '/',
        action: async (page) => {
          await page.getByRole('button', { name: /book/i }).first().click();
          await page.waitForTimeout(800);
        },
      },
    ],
  },
  {
    slug: 'payroll-attendance-system',
    base: 'https://jeg-ventures-corporation.vercel.app',
    pages: [{ name: 'login', path: '/' }],
  },
  {
    slug: 'leave-tracker',
    base: 'https://web-production-6729c.up.railway.app',
    pages: [
      { name: 'login', path: '/login' },
      { name: 'register', path: '/register' },
    ],
  },
  {
    slug: 'lendlite',
    base: 'https://web-production-a5b6c.up.railway.app',
    // Published in the project's README for visitors to try the demo.
    demo: {
      customer: { email: 'customer@lendlite.dev', password: 'Customer1234' },
      admin: { email: 'admin@lendlite.dev', password: 'Admin1234' },
    },
    pages: [
      { name: 'landing', path: '/' },
      { name: 'login', path: '/login' },
      { name: 'dashboard', path: '/dashboard', as: 'customer' },
      {
        name: 'schedule',
        path: '/applications/9f18eacb-cda0-4135-95be-1fca4f198eb2',
        as: 'customer',
      },
      { name: 'apply', path: '/applications/new', as: 'customer' },
      { name: 'admin-queue', path: '/admin', as: 'admin' },
      {
        name: 'admin-review',
        path: '/admin/applications/9f18eacb-cda0-4135-95be-1fca4f198eb2',
        as: 'admin',
      },
    ],
  },
];

/** Signed-in browser state per project role, created once (login endpoints are rate limited). */
const sessions = new Map();
async function sessionFor(browser, project, role) {
  const key = `${project.slug}:${role}`;
  if (sessions.has(key)) return sessions.get(key);
  const creds = project.demo?.[role];
  if (!creds) throw new Error(`${project.slug}: no demo account for role "${role}"`);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  // Wait for hydration, or the form submits natively before the app handles it.
  await page.goto(new URL('/login', project.base).toString(), {
    waitUntil: 'networkidle',
    timeout: 90_000,
  });
  await page.waitForTimeout(1500);
  await page.getByLabel(/email/i).fill(creds.email);
  await page.locator('input[type="password"]').fill(creds.password);
  await page.getByRole('button', { name: /^(sign in|log in|login)/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 });
  const state = await ctx.storageState();
  await ctx.close();
  sessions.set(key, state);
  return state;
}

// Black Fox shows a promo pop-up once per session; mark it as seen so it does not cover the page.
const INIT_SCRIPT = `try { sessionStorage.setItem('blackfox-promo-seen', '1'); } catch {}`;

async function settle(page) {
  // Railway apps can cold-start; give the first byte up to a minute.
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(1200);
}

async function capture(browser, project, pg) {
  const url = new URL(pg.path, project.base).toString();
  const outPublic = path.join(PUBLIC_DIR, project.slug);
  const outDocs = path.join(DOCS_DIR, project.slug);
  mkdirSync(outPublic, { recursive: true });
  mkdirSync(outDocs, { recursive: true });

  const shots = [
    { suffix: '', options: { viewport: { width: 1440, height: 900 } }, full: true },
    { suffix: '-mobile', options: { ...devices['iPhone 13'] }, full: false },
  ];
  for (const shot of shots) {
    const storageState = pg.as ? await sessionFor(browser, project, pg.as) : undefined;
    const ctx = await browser.newContext({
      ...shot.options,
      reducedMotion: 'reduce',
      ...(storageState ? { storageState } : {}),
    });
    await ctx.addInitScript(INIT_SCRIPT);
    const page = await ctx.newPage();
    // One retry: a cold start or a network blip should not abort the whole run.
    await page
      .goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 })
      .catch(() => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 }));
    await settle(page);
    if (pg.action) await pg.action(page);
    const file = `${pg.name}${shot.suffix}.jpg`;
    await page.screenshot({ path: path.join(outPublic, file), type: 'jpeg', quality: 82 });
    if (shot.full) {
      await page.screenshot({
        path: path.join(outDocs, `${pg.name}-full.jpg`),
        type: 'jpeg',
        quality: 70,
        fullPage: true,
      });
    }
    console.log(`  ${project.slug}/${file}  <- ${page.url()}  "${await page.title()}"`);
    await ctx.close();
  }
}

const only = process.argv[2];
const browser = await chromium.launch();
try {
  for (const project of PROJECTS.filter((p) => !only || p.slug === only)) {
    console.log(project.slug);
    for (const pg of project.pages) await capture(browser, project, pg);
  }
} finally {
  await browser.close();
}
console.log(`lib/phone-shots.ts: ${writePhoneShots()} screenshots with a phone version`);
