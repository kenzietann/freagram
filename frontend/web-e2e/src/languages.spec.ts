import { expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';

test.describe('languages', () => {
  test('the interface switches language at once, and keeps it', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Language' }).selectOption('ja');
    await expect(
      page.getByRole('heading', { level: 1, name: /ダイアグラムを書く/ }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');

    await page.reload();
    await expect(
      page.getByRole('link', { name: 'サインイン' }).first(),
    ).toBeVisible();
    await expect(page).toHaveTitle(/書いて、描いて/);
  });

  test('signed in, every page speaks it too', async ({ page }) => {
    await signIn(page, newIdentity());
    await page.goto('/settings/appearance');
    await page.getByRole('combobox', { name: 'Language' }).selectOption('es');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Apariencia' }),
    ).toBeVisible();
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Todos los diagramas' }),
    ).toBeVisible();
    await expect(page).toHaveTitle('Diagramas — Freagram');
  });
});
