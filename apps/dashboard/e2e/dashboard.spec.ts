import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

const shots = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'docs',
  'screenshots',
  'phase-10',
);
const WEB = 'http://localhost:3000';
const GATEWAY = 'http://localhost:4000';
const CATALOG = 'http://localhost:8000';
const SLUG = 'cortex-path';

const email = process.env.ADMIN_EMAIL ?? '';
const password = process.env.ADMIN_PASSWORD ?? '';

async function signIn(page: Page, user = email, pass = password) {
  await page.getByLabel('Email').fill(user);
  await page.getByLabel('Password').fill(pass);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function catalogSummary(): Promise<string> {
  const res = await fetch(`${CATALOG}/projects/${SLUG}`);
  return ((await res.json()) as { summary: string }).summary;
}

let originalSummary = '';

test.beforeAll(async () => {
  originalSummary = await catalogSummary();
});

// Safety net: if the edit test fails midway, put the seed data back through the real admin API.
test.afterAll(async () => {
  if ((await catalogSummary()) === originalSummary) return;
  const login = await fetch(`${GATEWAY}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const { accessToken } = (await login.json()) as { accessToken: string };
  await fetch(`${GATEWAY}/admin/projects/${SLUG}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ summary: originalSummary }),
  });
});

test('signed-out visit goes to login, then back to the exact page (typed search params kept)', async ({
  page,
}) => {
  await page.goto('/orders?status=paid&sort=amountCents&dir=asc');
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await signIn(page);

  await expect(page).toHaveURL(/\/orders\?/);
  const url = new URL(page.url());
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    status: 'paid',
    sort: 'amountCents',
    dir: 'asc',
  });
  await expect(page.getByTestId('mode-badge')).toContainText(`Admin · ${email}`);
  await expect(page.getByLabel('Filter by status')).toHaveValue('paid');
  await expect(page.getByRole('columnheader', { name: /amount/i })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );

  // Screenshot of the full table with the default view: no filter, newest first.
  await page.getByRole('link', { name: 'Orders' }).click();
  await expect(page.getByRole('columnheader', { name: /created/i })).toHaveAttribute(
    'aria-sort',
    'descending',
  );
  await expect(page.getByRole('row').nth(1)).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'orders-table.png'), fullPage: true });
});

test('admin edits a project; the website shows it after cache invalidation', async ({ page }) => {
  // Warm the website's catalog cache first, so a fresh value proves the invalidation worked.
  await page.goto(`${WEB}/projects`);
  await expect(page.getByText(originalSummary).first()).toBeVisible();

  await page.goto('/login');
  await signIn(page);
  await page.getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByTestId(`project-${SLUG}`)).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'projects-list.png'), fullPage: true });

  await page.getByTestId(`project-${SLUG}`).getByRole('link', { name: /^Edit/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${SLUG}$`));
  const edited = `${originalSummary} [edited by e2e ${Date.now()}]`;
  await page.getByLabel('Summary').fill(edited);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'project-edit.png'), fullPage: true });

  // Optimistic update + refetch: the list shows the new summary too.
  await page.getByRole('link', { name: 'All projects' }).click();
  await expect(page.getByTestId(`project-${SLUG}`)).toContainText('[edited by e2e');

  // Gateway -> catalog (service key) -> gateway calls the site's /api/revalidate.
  await expect(async () => {
    await page.goto(`${WEB}/projects`);
    await expect(page.getByText(edited).first()).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });

  // Revert through the dashboard as well, and see the site follow.
  await page.goto(`/projects/${SLUG}`);
  await page.getByLabel('Summary').fill(originalSummary);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  expect(await catalogSummary()).toBe(originalSummary);
  await expect(async () => {
    await page.goto(`${WEB}/projects`);
    await expect(page.getByText(edited)).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
});

test('a non-admin account is refused', async ({ page, request }) => {
  const demoEmail = `e2e-${Date.now()}@example.test`;
  const demoPassword = 'demo-password-12345';
  const reg = await request.post(`${GATEWAY}/auth/register`, {
    data: { email: demoEmail, password: demoPassword },
  });
  expect(reg.status()).toBe(201);

  await page.goto('/login');
  await signIn(page, demoEmail, demoPassword);
  await expect(page.getByRole('alert')).toHaveText(/not an admin/i);
  await expect(page).toHaveURL(/\/login/);

  // The refresh cookie was revoked: a reload does not sneak back in.
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login/);
});

test('demo mode from the Lab is read-only', async ({ page }) => {
  await page.goto(`${WEB}/lab#dashboard`);
  await page.getByRole('link', { name: 'Open the dashboard demo' }).click();

  await expect(page).toHaveURL('http://localhost:5173/');
  await expect(page.getByTestId('mode-badge')).toHaveText('Demo mode · read-only');
  for (const service of ['gateway', 'catalog', 'engine']) {
    await expect(page.getByTestId(`health-${service}`)).toContainText('ok');
  }
  await expect(page.getByTestId('visits-total')).toHaveText(/^\d+$/);
  await page.screenshot({ path: path.join(shots, 'overview-demo.png'), fullPage: true });

  await page.getByRole('link', { name: 'Orders' }).click();
  await expect(page.getByText(/of \d+ orders/)).toBeVisible();
  await expect(page.getByText('hidden in demo').first()).toBeVisible();

  await page.getByRole('link', { name: 'Projects' }).click();
  await expect(page.getByRole('button', { name: 'New project' })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Delete/ }).first()).toBeDisabled();
  await page.getByTestId(`project-${SLUG}`).getByRole('link', { name: /^View/ }).click();
  await expect(page.getByLabel('Summary')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
});
