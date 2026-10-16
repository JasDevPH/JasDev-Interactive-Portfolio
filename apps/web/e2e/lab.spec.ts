import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

// Lab panels against the local compose stack (gateway :4000, catalog :8000, engine :8080).
const shots = path.resolve(import.meta.dirname, '..', '..', '..', 'docs', 'screenshots', 'phase-9');

/**
 * Panel screenshot as a clip of the full page. Reads the box straight from the DOM: Playwright's
 * element screenshot/scroll helpers wait for the element to be still, and the live JWT
 * countdown re-renders every second.
 */
async function shoot(page: Page, id: string, file = id) {
  const box = await page.evaluate((testId) => {
    const el = document.querySelector(`[data-testid="${testId}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: r.left + window.scrollX,
      y: r.top + window.scrollY,
      width: r.width,
      height: r.height,
    };
  }, `panel-${id}`);
  if (!box) throw new Error(`panel ${id} not found`);
  await page.screenshot({ path: path.join(shots, `${file}.png`), clip: box, fullPage: true });
}

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 1000 });
});

test('payments: tier -> simulated checkout -> signed webhook -> paid timeline', async ({
  page,
}) => {
  await page.goto('/lab#payments');
  const panel = page.getByTestId('panel-payments');
  // First call of the suite: allow for a cold gateway right after `make gateway`.
  await expect(panel.getByTestId('payments-mode')).toBeVisible({ timeout: 15_000 });
  await expect(panel.getByTestId('test-card-hint')).toContainText('4242 4242 4242 4242');
  await panel.getByTestId('tier-lunch').click();
  await expect(panel.getByTestId('tier-lunch')).toHaveAttribute('aria-checked', 'true');
  await shoot(page, 'payments');

  await panel.getByTestId('checkout').click();
  // Simulated mode (PAYMENTS_MODE=simulated) checks out in an in-page modal.
  const modal = page.getByTestId('checkout-modal');
  await expect(modal.getByRole('dialog')).toContainText('$15.00');
  await modal.getByTestId('sim-pay').click();
  await expect(modal.getByTestId('sim-pay')).toContainText('Processing');
  const result = modal.getByTestId('checkout-result');
  await expect(result).toHaveAttribute('data-status', 'paid', { timeout: 15_000 });
  await expect(result).toContainText('Payment successful');
  // Closes on its own after the countdown, back on the Lab with the outcome.
  await expect(modal).toBeHidden({ timeout: 6_000 });
  await expect(panel.getByTestId('payments-message')).toContainText('Payment successful');
  await panel.getByRole('link', { name: /View webhook timeline/ }).click();

  await page.waitForURL(/\/lab\/payments\/success\?session_id=cs_test_sim/);
  await expect(page.getByTestId('payment-status')).toContainText('paid', { timeout: 25_000 });
  await expect(page.getByTestId('webhook-timeline')).toContainText('checkout.session.completed');
  await expect(page.getByTestId('recent-orders')).toContainText('lunch');
  await expect(page.getByTestId('console-entry').first()).toBeVisible();
  await page.screenshot({ path: path.join(shots, 'payments-result.png'), fullPage: true });
});

test('auth: register, inspect claims, rotate, simulate theft', async ({ page }) => {
  await page.goto('/lab#auth');
  const panel = page.getByTestId('panel-auth');
  await panel.getByTestId('register-demo').click();
  const jwt = panel.getByTestId('jwt-inspection');
  await expect(jwt).toBeVisible();
  await expect(jwt).toContainText('role');
  await expect(panel.getByTestId('jwt-countdown')).toHaveText(/expires in 1[45]:\d\d/);
  await expect(panel.getByTestId('security-headers')).toContainText('strict-transport-security');
  const firstJti = await jwt.locator('dd').nth(3).textContent();

  await panel.getByTestId('rotate-token').click();
  await expect(panel.getByTestId('auth-message')).toContainText('rotated');
  await expect(jwt.locator('dd').nth(3)).not.toHaveText(firstJti ?? '');
  await shoot(page, 'auth');

  await panel.getByTestId('simulate-theft').click();
  const steps = panel.getByTestId('theft-steps').getByRole('listitem');
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText('200');
  await expect(steps.nth(1)).toContainText('attacker');
  await expect(steps.nth(1)).toContainText('reuse detected');
  await expect(steps.nth(2)).toContainText('401');
  // The old access token died with the family: the inspection call now fails with 401.
  await expect(panel.getByTestId('console-status').first()).toHaveText('401');
  await shoot(page, 'auth', 'auth-theft');
});

test('rate limiter: 30 requests -> 200s then 429s with remaining-quota headers', async ({
  page,
}) => {
  await page.goto('/lab#rate-limit');
  const panel = page.getByTestId('panel-rate-limit');
  await panel.getByTestId('fire-requests').click();
  await expect(panel.getByTestId('fire-requests')).toHaveText(/Fire 30 requests/, {
    timeout: 30_000,
  });
  const ok = Number(await panel.getByTestId('count-200').textContent());
  const limited = Number(await panel.getByTestId('count-429').textContent());
  expect(ok + limited).toBe(30);
  expect(limited).toBeGreaterThanOrEqual(10); // 20/min bucket (fewer 200s if re-run within a minute)
  await expect(panel.getByTestId('rate-chart').locator('rect')).toHaveCount(30);
  await expect(panel.getByText(/Last response: 429/)).toBeVisible();
  await shoot(page, 'rate-limit');
});

test('cache: invalidate, then MISS followed by HIT', async ({ page }) => {
  await page.goto('/lab#cache');
  const panel = page.getByTestId('panel-cache');
  await panel.getByTestId('invalidate-cache').click();
  await expect(panel.getByRole('status')).toContainText('Cache invalidated');
  await panel.getByTestId('fetch-twice').click();
  await expect(panel.getByTestId('cache-shot-0')).toContainText('MISS');
  await expect(panel.getByTestId('cache-shot-1')).toContainText('HIT');
  await shoot(page, 'cache');
});

test('polyglot: three languages agree; Go worker pool reports throughput', async ({ page }) => {
  await page.goto('/lab#polyglot');
  const panel = page.getByTestId('panel-polyglot');
  await panel.getByRole('radio', { name: '50,000' }).click();
  await panel.getByTestId('start-race').click();
  await expect(panel.getByTestId('race-agreement')).toContainText('All three agree: 5,133 primes');
  for (const id of ['gateway', 'catalog', 'engine']) {
    await expect(panel.getByTestId(`lane-${id}-value`)).toContainText('ms');
  }
  await panel.getByTestId('worker-slider').fill('8');
  await panel.getByTestId('run-pool').click();
  await expect(panel.getByTestId('pool-result')).toContainText('jobs/s');
  await shoot(page, 'polyglot');
});

test('data stores: live counts per database', async ({ page }) => {
  await page.goto('/lab#data');
  const panel = page.getByTestId('panel-data');
  await expect(panel.getByTestId('store-MongoDB')).toContainText(/Projects\s*\d+/);
  await expect(panel.getByTestId('store-PostgreSQL')).toContainText(/Users\s*\d+/);
  await expect(panel.getByTestId('store-Redis')).toContainText(/Keys\s*\d+/);
  await panel.getByTestId('refresh-counts').click();
  await expect(panel.getByTestId('console-entry')).toHaveCount(2);
  await shoot(page, 'data');
});

test.describe('keyboard-only', () => {
  /** Tab forward until the element with `testId` has focus (fails if unreachable). */
  async function tabTo(page: Page, testId: string, maxTabs = 250) {
    for (let i = 0; i < maxTabs; i++) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() =>
        document.activeElement?.getAttribute('data-testid'),
      );
      if (focused === testId) return;
    }
    throw new Error(`${testId} is not reachable with the keyboard`);
  }

  test('every panel is operable without a mouse', async ({ page }) => {
    await page.goto('/lab');

    // Payments: choose a tier with Space (checkout itself navigates away; reachability checked).
    await tabTo(page, 'tier-sponsor');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('tier-sponsor')).toHaveAttribute('aria-checked', 'true');
    await tabTo(page, 'checkout');

    // Auth: register with Enter.
    await tabTo(page, 'register-demo');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('jwt-inspection')).toBeVisible();

    // Rate limiter: fire with Space.
    await tabTo(page, 'fire-requests');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('fire-requests')).toHaveText(/Fire 30 requests/, {
      timeout: 30_000,
    });

    // Cache: fetch twice with Enter.
    await tabTo(page, 'fetch-twice');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('cache-shot-1')).toContainText(/HIT|MISS/);

    // Polyglot: race with Enter, worker slider with arrow keys.
    await tabTo(page, 'start-race');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('race-agreement')).toContainText('All three agree');
    await tabTo(page, 'worker-slider');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('worker-slider')).toHaveValue('6');

    // Data: refresh with Enter.
    await tabTo(page, 'refresh-counts');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('panel-data').getByTestId('console-entry')).toHaveCount(2);

    // Console rows expand from the keyboard too.
    const row = page
      .getByTestId('panel-data')
      .getByTestId('console-entry')
      .first()
      .getByRole('button');
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(row).toHaveAttribute('aria-expanded', 'true');
  });
});
