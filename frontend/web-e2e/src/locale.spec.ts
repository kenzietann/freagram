import { type Page, expect, test } from '@playwright/test';

/** Pretends the visit comes from a country, as Cloudflare would say. */
const from = (page: Page, country: string) =>
  page.route('**/country', (route) =>
    route.fulfill({
      json: { country },
      headers: { 'cache-control': 'no-store' },
    }),
  );

test.describe('the language a first visit starts in', () => {
  test('is the language of the country, where we speak it', async ({
    page,
  }) => {
    await from(page, 'JP');
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  });

  test('is English where we do not', async ({ page }) => {
    await from(page, 'FR');
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('is the one chosen before, wherever the visit comes from', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem('freagram.locale', 'ko'),
    );
    await from(page, 'JP');
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  });
});
