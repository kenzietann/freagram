import { expect, test } from '@playwright/test';
import { answerConsent, newIdentity } from './support/auth';

test.describe('privacy policy', () => {
  test('can be read by anyone, from the home page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Privacy policy' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page).toHaveTitle('Privacy policy — Freagram');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Privacy policy' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: /What we keep/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'contact@freagram.app' }),
    ).toHaveAttribute('href', 'mailto:contact@freagram.app');
  });

  test('no account is made without agreeing to it', async ({ page }) => {
    await page.goto('/signup');
    await page.getByLabel('Name', { exact: true }).fill('Grace Hopper');
    await page.getByLabel('Username', { exact: true }).fill('grace-e2e');
    await page.getByLabel('Email', { exact: true }).fill('grace@example.com');
    await page
      .getByLabel('Password', { exact: true })
      .fill('a long enough password');
    await page.getByRole('button', { name: 'Create account' }).click();
    // The browser stops at the box; nothing is sent.
    const box = page.getByRole('checkbox', { name: /privacy policy/ });
    await expect(box).toBeFocused();
    await expect(page).toHaveURL(/\/signup$/);

    // Google and GitHub wait for it too.
    await expect(
      page.getByRole('button', { name: 'Continue with Google' }),
    ).toBeDisabled();
    await box.check();
    await expect(
      page.getByRole('link', { name: 'Continue with Google' }),
    ).toBeVisible();
  });

  test('a first Google sign-in from the sign-in page is asked to agree first', async ({
    page,
  }) => {
    const ada = newIdentity();
    await page.goto('/login');
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);

    await expect(page).toHaveURL(/\/signup\?error=privacy_required$/);
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'tick the privacy policy box' }),
    ).toBeVisible();

    await page.getByRole('checkbox', { name: /privacy policy/ }).check();
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);
    await expect(
      page.getByRole('button', { name: `Account menu for ${ada.name}` }),
    ).toBeVisible();
  });
});
