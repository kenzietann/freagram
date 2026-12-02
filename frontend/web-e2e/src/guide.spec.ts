import { expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';

test.describe('user guide', () => {
  test('explains every part of Freagram, and can be searched', async ({
    page,
  }) => {
    await signIn(page, newIdentity());
    await page.getByRole('button', { name: /^Account menu for/ }).click();
    await page.getByRole('menuitem', { name: 'User guide' }).click();
    await expect(page).toHaveURL(/\/guide$/);
    await expect(page).toHaveTitle('User guide — Freagram');
    await expect(
      page.getByRole('heading', { level: 1, name: 'User guide' }),
    ).toBeVisible();
    for (const section of [
      'Getting started',
      'Editing on the canvas',
      'Working together',
      'Keyboard shortcuts',
    ]) {
      await expect(
        page.getByRole('heading', { level: 2, name: section }),
      ).toBeVisible();
    }

    // The keys shown are the person's own.
    const addNodes = page.locator('.item', { hasText: 'Add nodes' });
    await expect(addNodes.locator('fg-keys')).toHaveText('N');

    await page
      .getByRole('searchbox', { name: 'Search the guide' })
      .fill('trash');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Your diagrams',
    ]);
    await page
      .getByRole('searchbox', { name: 'Search the guide' })
      .fill('zzzz');
    await expect(
      page.getByText('Nothing in the guide matches “zzzz”.'),
    ).toBeVisible();
  });
});
