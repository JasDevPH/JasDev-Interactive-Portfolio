import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('loads with hero, both paths, selected work, Lab rows and the process', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/JasDev/);
    // The accessible headline is the stable sentence, not the cycling animation.
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
      'I build production-grade web platforms, from requirements to deployment.',
    );
    await expect(page.getByTestId('path-hiring')).toHaveAttribute('href', '/projects');
    await expect(page.getByTestId('path-project')).toHaveAttribute(
      'href',
      '/contact?topic=project',
    );
    await expect(page.getByRole('heading', { name: 'Selected work' })).toBeVisible();
    await expect(page.getByTestId('work-card').first()).toBeVisible();
    await expect(page.getByTestId('view-more-projects')).toHaveAttribute('href', '/projects');
    await expect(page.getByTestId('lab-row')).toHaveCount(7);
    await expect(page.getByRole('heading', { name: 'How I work' })).toBeVisible();
    await expect(page.getByTestId('process-stage')).toHaveCount(8);
  });

  test('header: Work, Lab, About and the Get in touch button', async ({ page }) => {
    await page.goto('/');
    const header = page.getByRole('banner');
    for (const name of ['Work', 'Lab', 'About']) {
      await expect(header.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await header.getByRole('link', { name: 'Get in touch' }).click();
    await expect(page).toHaveURL(/\/contact$/);
  });

  test('Lab rows link to Lab demos', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('lab-row').first().click();
    await expect(page).toHaveURL(/\/lab#payments$/);
    await expect(page.locator('#payments')).toBeVisible();
  });
});

test.describe('projects', () => {
  test('stack chip filtering narrows the list and updates the URL', async ({ page }) => {
    await page.goto('/projects');
    const cards = page.getByTestId('project-card');
    const total = await cards.count();
    expect(total).toBeGreaterThan(3);

    // Pick a chip that narrows the list; its badge says how many projects use that stack.
    const chips = page.getByTestId('stack-chip');
    let chip = chips.first();
    let expected = 0;
    for (const c of await chips.all()) {
      const n = Number((await c.locator('span').last().textContent())?.trim());
      if (n > 0 && n < total) {
        chip = c;
        expected = n;
        break;
      }
    }
    expect(expected).toBeGreaterThan(0);
    await chip.click();
    await expect(page).toHaveURL(/stack=/);
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(expected);

    await chip.click();
    await expect(page).not.toHaveURL(/stack=/);
    await expect(cards).toHaveCount(total);
  });

  test('search filters by keyword and shows an empty state', async ({ page, request }) => {
    const catalog = process.env.WEB_CATALOG_URL ?? 'http://localhost:8000';
    const res = await request.get(`${catalog}/projects?q=payroll&limit=50`);
    const n = ((await res.json()) as { items: unknown[] }).items.length;
    expect(n).toBeGreaterThan(0);
    await page.goto('/projects');
    const search = page.getByTestId('project-search');
    await search.fill('payroll');
    await expect(page).toHaveURL(/q=payroll/);
    await expect(page.getByTestId('project-card')).toHaveCount(n);
    await search.fill('zzzz-no-such-project');
    await expect(page.getByText('No projects match these filters.')).toBeVisible();
  });

  test('filters in the URL are applied on load (shareable)', async ({ page, request }) => {
    // Expected count straight from the catalog, so new projects do not break the test.
    const catalog = process.env.WEB_CATALOG_URL ?? 'http://localhost:8000';
    const res = await request.get(`${catalog}/projects?category=enterprise&limit=50`);
    const n = ((await res.json()) as { items: unknown[] }).items.length;
    await page.goto('/projects?category=enterprise');
    await expect(page.getByTestId('result-count')).toContainText(`${n} project`);
    await expect(page.getByTestId('project-card')).toHaveCount(n);
  });
});

test.describe('case study', () => {
  test('renders problem, architecture diagram, stack and highlights', async ({ page }) => {
    await page.goto('/projects/cortex-path');
    await expect(page.getByRole('heading', { level: 1, name: 'CortexPath' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The problem' })).toBeVisible();
    const diagram = page.getByRole('list', { name: /Architecture/ });
    await expect(diagram.getByRole('listitem')).toHaveCount(6);
    await expect(diagram).toContainText('pgvector');
    await expect(page.locator('ul[aria-label="Screenshots"] img')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Tech stack' })).toBeVisible();
  });

  test('unknown project returns the 404 page', async ({ page }) => {
    const res = await page.goto('/projects/does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});

test.describe('about', () => {
  test('portrait, intro, experience, awards, education, skills and the résumé', async ({
    page,
  }) => {
    await page.goto('/about');
    await expect(page.getByRole('heading', { level: 1 })).toContainText("Hi, I'm Jay");
    await expect(page.getByRole('img', { name: /Portrait of/ })).toBeVisible();
    for (const name of ['Experience', 'Awards', 'Education', 'Skills']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: /Download résumé/ }).first()).toHaveAttribute(
      'href',
      '/resume.pdf',
    );
  });
});

test.describe('theme', () => {
  test('toggles between light and dark and persists across navigation', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const html = page.locator('html');
    await expect(html).not.toHaveClass(/dark/);

    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveClass(/dark/);

    await page.getByRole('link', { name: 'Work', exact: true }).first().click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(html).toHaveClass(/dark/);

    await page.getByTestId('theme-toggle').click();
    await expect(html).not.toHaveClass(/dark/);
  });
});

test.describe('contact', () => {
  test('shows validation errors without submitting to the gateway', async ({ page }) => {
    await page.goto('/contact');
    await page.getByLabel('Name', { exact: true }).fill('Ada');
    await page.getByLabel('Email', { exact: true }).fill('not-an-email');
    await page.getByLabel('Message', { exact: true }).fill('short');
    await page.getByRole('button', { name: 'Send message' }).click();
    // (Next.js also renders a hidden route announcer with role=alert, so match by text.)
    await expect(
      page.getByRole('alert').filter({ hasText: 'Please fix the highlighted fields' }),
    ).toBeVisible();
    await expect(page.getByText('Please enter a valid email')).toBeVisible();
    await expect(page.getByLabel('Email', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    // The topic is required too.
    await expect(page.getByText('Please choose what this is about')).toBeVisible();
  });

  test('a topic link preselects the choice, and the page says what happens next', async ({
    page,
  }) => {
    await page.goto('/contact?topic=project');
    await expect(page.getByTestId('topic-project')).toBeChecked();
    await expect(page.getByTestId('topic-job')).not.toBeChecked();
    await expect(page.getByRole('heading', { name: 'What happens next' })).toBeVisible();
    await page.goto('/contact?topic=nonsense');
    await expect(page.getByTestId('topic-project')).not.toBeChecked();
  });

  test('honeypot field is hidden from people and assistive tech', async ({ page }) => {
    await page.goto('/contact');
    const honeypot = page.locator('#website');
    await expect(honeypot).not.toBeInViewport(); // off-screen for sighted users
    await expect(page.locator('[aria-hidden="true"]').filter({ has: honeypot })).toHaveCount(1);
    await expect(honeypot).toHaveAttribute('tabindex', '-1'); // never reached by Tab
    // It is not exposed in the accessibility tree.
    await expect(page.getByRole('textbox', { name: 'Website' })).toHaveCount(0);
  });
});

test('security headers are set', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(h['x-powered-by']).toBeUndefined();
});

test('SEO routes respond', async ({ request }) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain('/projects/cortex-path');
  expect((await request.get('/robots.txt')).status()).toBe(200);
  const og = await request.get('/opengraph-image');
  expect(og.status()).toBe(200);
  expect(og.headers()['content-type']).toBe('image/png');
});
