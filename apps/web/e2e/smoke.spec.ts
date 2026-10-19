import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('loads with hero, both paths, selected work, Lab rows and the process', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Jay Arnon Sinahunon · Full-stack developer');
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

  test('screenshots open in an in-page viewer with arrows, keys and close', async ({ page }) => {
    await page.goto('/projects/cortex-path');
    const thumbs = page.getByTestId('gallery-thumb');
    const count = await thumbs.count();
    expect(count).toBeGreaterThan(1);
    const url = page.url();
    await thumbs.nth(0).click();
    const viewer = page.getByTestId('gallery-viewer');
    await expect(viewer).toBeVisible();
    await expect(page).toHaveURL(url); // no navigation, no new tab
    await expect(viewer).toContainText(`1 / ${count}`);
    await page.getByTestId('gallery-next').click();
    await expect(viewer).toContainText(`2 / ${count}`);
    await page.keyboard.press('ArrowLeft');
    await expect(viewer).toContainText(`1 / ${count}`);
    await page.getByTestId('gallery-prev').click(); // wraps to the last one
    await expect(viewer).toContainText(`${count} / ${count}`);
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await thumbs.nth(1).click();
    await expect(viewer).toContainText(`2 / ${count}`);
    await page.getByTestId('gallery-close').click();
    await expect(viewer).toBeHidden();
    await expect(thumbs.nth(1)).toBeFocused(); // focus returns to the thumbnail
  });

  test('the viewer shows a skeleton until the screenshot has loaded', async ({ page }) => {
    await page.goto('/projects/cortex-path');
    // Hold the full-size image back so the loading state is observable.
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    await page.route(/\/_next\/image\?.*w=(1080|1200|1920|2048|3840)/, async (route) => {
      await held;
      await route.continue();
    });
    await page.getByTestId('gallery-thumb').nth(1).click();
    const skeleton = page.getByTestId('gallery-skeleton');
    await expect(skeleton).toBeVisible();
    await expect(skeleton).toHaveAccessibleName(/Loading screenshot/);
    release();
    await expect(skeleton).toBeHidden();
    await expect(page.getByTestId('gallery-viewer').getByRole('img')).toBeVisible();
  });

  test('the viewer shows phone captures on phones, desktop captures elsewhere', async ({
    browser,
  }) => {
    const shownSrc = async (width: number, slug: string) => {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      await page.goto(`/projects/${slug}`);
      await page.getByTestId('gallery-thumb').first().click();
      const img = page.getByTestId('gallery-viewer').getByRole('img');
      await expect(img).toBeVisible();
      await expect(page.getByTestId('gallery-skeleton')).toBeHidden();
      const src = await img.evaluate((el) =>
        decodeURIComponent((el as HTMLImageElement).currentSrc),
      );
      await page.close();
      return src;
    };
    expect(await shownSrc(390, 'cortex-path')).toContain('-mobile.jpg');
    expect(await shownSrc(1280, 'cortex-path')).not.toContain('-mobile.jpg');
    // JEG Payroll's signed-in screens have no phone capture: desktop on every screen.
    expect(await shownSrc(390, 'payroll-attendance-system')).not.toContain('-mobile.jpg');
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
  test('the site is always dark, whatever the visitor prefers, with no toggle', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.getByTestId('theme-toggle')).toHaveCount(0);
    // Blue buttons carry white text (Kinetic design).
    const button = page.getByRole('banner').getByRole('link', { name: 'Get in touch' });
    await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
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

test.describe('turnstile', () => {
  // Only when the build has a site key (CI and local runs use Cloudflare's always-pass test key).
  test.skip(!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, 'no Turnstile site key in this build');

  test('the contact form gets a token for the server action to forward', async ({ page }) => {
    await page.goto('/contact');
    await expect(page.locator('form input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
      timeout: 15_000,
    });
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
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /api/');
  for (const path of ['/favicon.ico', '/icon.svg', '/apple-icon', '/manifest.webmanifest']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
});

test('llms.txt is Markdown for AI assistants', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('text/markdown');
  const body = await res.text();
  expect(body.startsWith('# Jay Arnon Sinahunon')).toBe(true);
  expect(body).toContain('## Case studies');
});

test('ARD manifest and its OpenAPI document are served to agents', async ({ request }) => {
  for (const path of ['/.well-known/ard.json', '/.well-known/ai-catalog.json']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()['access-control-allow-origin'], path).toBe('*');
    const manifest = (await res.json()) as { entries: { url: string }[] };
    expect(manifest.entries.length, path).toBeGreaterThan(0);
  }
  const openapi = await request.get('/openapi/projects.json');
  expect(openapi.status()).toBe(200);
  expect(((await openapi.json()) as { openapi: string }).openapi).toBe('3.1.0');
});

test.describe('SEO metadata', () => {
  const meta = (page: import('@playwright/test').Page, key: string) =>
    page.locator(`meta[property="${key}"], meta[name="${key}"]`).first();

  test('every page has its own title, canonical and social preview', async ({ page }) => {
    for (const [path, title] of [
      ['/', 'Jay Arnon Sinahunon · Full-stack developer'],
      ['/projects', 'Work · Jay Arnon Sinahunon'],
      ['/about', 'About · Jay Arnon Sinahunon'],
      ['/contact', 'Contact · Jay Arnon Sinahunon'],
      ['/lab', 'Lab · Jay Arnon Sinahunon'],
    ] as const) {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
      await expect(meta(page, 'og:title')).toHaveAttribute('content', title);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new RegExp(`${path === '/' ? '/?' : path}$`),
      );
      await expect(meta(page, 'og:image')).toHaveAttribute('content', /opengraph-image/);
      const description = await meta(page, 'description').getAttribute('content');
      expect(description?.length ?? 0, `${path} description`).toBeLessThanOrEqual(160);
    }
  });

  test('structured data: Person + WebSite site-wide, CreativeWork on case studies', async ({
    page,
  }) => {
    await page.goto('/projects/cortex-path');
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = blocks.flatMap((b) => {
      const data = JSON.parse(b) as { '@type'?: string; '@graph'?: { '@type': string }[] };
      return data['@graph'] ? data['@graph'].map((n) => n['@type']) : [data['@type']];
    });
    expect(types).toEqual(expect.arrayContaining(['Person', 'WebSite', 'CreativeWork']));
    // The case study previews its own screenshot, not the generic image.
    await expect(meta(page, 'og:image')).toHaveAttribute('content', /\/projects\/cortex-path\//);
    await expect(meta(page, 'og:type')).toHaveAttribute('content', 'article');
  });
});
