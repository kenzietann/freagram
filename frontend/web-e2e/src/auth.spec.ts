import { expect, test } from '@playwright/test';
import {
  agreeAndContinue,
  answerConsent,
  newIdentity,
  signIn,
} from './support/auth';

test.describe('signing in', () => {
  test('a visitor sees the homepage, signs in with Google and stays signed in', async ({
    page,
  }) => {
    const ada = newIdentity();

    // The homepage shows the product: a diagram drawn from the code beside it.
    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'Write a diagram, or let your agent draw it',
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('img', { name: /The diagram the code draws/ }),
    ).toBeVisible();
    // A page that needs signing in still sends the visitor there.
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/login\?returnTo=/);

    await page.goto('/');
    await page.getByRole('link', { name: 'Start a diagram' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);
    // New here: the privacy policy first.
    await agreeAndContinue(page, ada);

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Diagrams' })).toBeVisible();

    await page
      .getByRole('button', { name: `Account menu for ${ada.name}` })
      .click();
    const menu = page.getByRole('menu');
    await expect(menu).toContainText(ada.name);
    await expect(menu).toContainText(ada.email);
    await page.keyboard.press('Escape');

    // The session lives in cookies, so a reload keeps the user signed in.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Diagrams' })).toBeVisible();
  });

  test('session cookies are not readable by scripts', async ({
    page,
    context,
  }) => {
    await signIn(page, newIdentity());

    const cookies = await context.cookies();
    const byName = Object.fromEntries(
      cookies.map((cookie) => [cookie.name, cookie]),
    );
    expect(byName['fg_access']).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
    });
    expect(byName['fg_csrf']).toMatchObject({
      httpOnly: false,
      secure: true,
      sameSite: 'Lax',
    });

    const visibleToScripts = await page.evaluate(() => document.cookie);
    expect(visibleToScripts).toContain('fg_csrf=');
    expect(visibleToScripts).not.toContain('fg_access');
    expect(visibleToScripts).not.toContain('fg_refresh');
  });

  test('signing in with GitHub works too', async ({ page }) => {
    const grace = newIdentity('Grace Hopper');
    await signIn(page, grace, 'github');
    await expect(page.getByRole('heading', { name: 'Diagrams' })).toBeVisible();
  });

  test('returns to the page the visitor asked for', async ({ page }) => {
    const ada = newIdentity();
    await page.goto('/settings/appearance');
    await expect(page).toHaveURL(/\/login\?returnTo=/);

    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);
    // New here: the privacy policy first, still heading for the same page.
    await agreeAndContinue(page, ada);

    await expect(page).toHaveURL(/\/settings\/appearance$/);
    await expect(
      page.getByRole('heading', { name: 'Appearance' }),
    ).toBeVisible();
  });

  test('explains a cancelled sign-in', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, newIdentity(), 'deny');

    await expect(page).toHaveURL(/\/login\?error=access_denied$/);
    await expect(
      page.getByRole('alert').filter({ hasText: 'Sign-in was cancelled' }),
    ).toBeVisible();
  });

  test('refuses an unverified email address', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Continue with GitHub' }).click();
    await answerConsent(page, { ...newIdentity(), verified: false });

    await expect(
      page.getByRole('alert').filter({ hasText: 'not verified' }),
    ).toBeVisible();
    await page.goto('/');
    await expect(
      page.getByRole('link', { name: 'Start a diagram' }).first(),
    ).toBeVisible();
  });

  test('the same verified email on both providers is one account', async ({
    page,
  }) => {
    const ada = newIdentity();
    await signIn(page, ada, 'google');
    await page
      .getByRole('button', { name: `Account menu for ${ada.name}` })
      .click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', { level: 1, name: /Write a diagram/ }),
    ).toBeVisible();

    await signIn(page, { ...ada, sub: `${ada.sub}-github` }, 'github');
    await page.goto('/settings/accounts');
    const accounts = page.getByRole('list').filter({ hasText: 'Google' });
    await expect(accounts.getByRole('listitem')).toHaveCount(2);
    await expect(
      page.getByRole('button', { name: 'Disconnect Google' }),
    ).toBeEnabled();
    await expect(
      page.getByRole('button', { name: 'Disconnect GitHub' }),
    ).toBeEnabled();
  });
});

test.describe('signed in', () => {
  test('signing out ends the session', async ({ page }) => {
    const ada = newIdentity();
    await signIn(page, ada);

    await page
      .getByRole('button', { name: `Account menu for ${ada.name}` })
      .click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', { level: 1, name: /Write a diagram/ }),
    ).toBeVisible();

    await page.goto('/settings');
    await expect(page).toHaveURL(/\/login/);
  });

  test('the display name can be changed', async ({ page }) => {
    const ada = newIdentity();
    await signIn(page, ada);
    await page.goto('/settings/profile');

    const save = page.getByRole('button', { name: 'Save changes' });
    await expect(save).toBeDisabled();
    await page.getByLabel('Display name').fill('Countess of Lovelace');
    await save.click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Profile updated' }),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Display name')).toHaveValue(
      'Countess of Lovelace',
    );
    await expect(
      page.getByRole('button', {
        name: 'Account menu for Countess of Lovelace',
      }),
    ).toBeVisible();
  });

  test('the theme choice is applied and remembered', async ({ page }) => {
    await signIn(page, newIdentity());
    await page.goto('/settings/appearance');

    await page.getByRole('radio', { name: /^Dark/ }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: /^Dark/ })).toBeChecked();

    await page.getByRole('radio', { name: /^Light/ }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('a second provider can be connected and disconnected', async ({
    page,
  }) => {
    const ada = newIdentity();
    await signIn(page, ada);
    await page.goto('/settings/accounts');

    // With one provider there is nothing to fall back on.
    await expect(
      page.getByRole('button', { name: 'Disconnect Google' }),
    ).toBeDisabled();

    await page.getByRole('link', { name: 'Connect GitHub' }).click();
    await answerConsent(page, { ...newIdentity(), name: ada.name });
    await expect(page).toHaveURL(/\/settings\/accounts\?connected=github$/);
    await expect(
      page.getByRole('status').filter({ hasText: 'GitHub is now connected' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Disconnect GitHub' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Disconnect GitHub?');
    await dialog.getByRole('button', { name: 'Disconnect' }).click();
    await expect(
      page.getByRole('link', { name: 'Connect GitHub' }),
    ).toBeVisible();
  });

  test('deleting the account requires typing the email and removes access', async ({
    page,
  }) => {
    const ada = newIdentity();
    await signIn(page, ada);
    await page.goto('/settings/danger');

    await page.getByRole('button', { name: /Delete my account/ }).click();
    const dialog = page.getByRole('alertdialog');
    const confirm = dialog.getByRole('button', { name: 'Delete account' });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('textbox').fill('not-my-email@example.com');
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('textbox').fill(ada.email);
    await confirm.click();

    await expect(page).toHaveURL(/\/login\?reason=deleted$/);
    await expect(
      page.getByRole('status').filter({ hasText: 'have been deleted' }),
    ).toBeVisible();
    await page.goto('/');
    await expect(
      page.getByRole('link', { name: 'Start a diagram' }).first(),
    ).toBeVisible();
  });
});
