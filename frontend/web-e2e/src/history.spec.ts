import { type Locator, type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  createFromTemplate,
  drawing,
  expectSaved,
  setSource,
  source,
} from './support/editor';

const stepCode = (name: string) =>
  `flowchart TD\n    start[${name} step] --> finish[Finish]\n`;

/** Writes a new state of the diagram and saves it as its own version. */
async function checkpoint(page: Page, name: string): Promise<void> {
  await setSource(page, stepCode(name));
  await expect(drawing(page)).toContainText(`${name} step`);
  await source(page).press('ControlOrMeta+s');
  await expectSaved(page);
}

const panel = (page: Page): Locator => page.locator('fg-history-panel');
const entries = (page: Page): Locator => panel(page).getByRole('listitem');
const banner = (page: Page): Locator =>
  page.locator('.banner--info').filter({ hasText: 'Viewing the version' });

test.describe('version history', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity('Grace Hopper'));
    await createFromTemplate(page, 'Flowchart');
  });

  test('lists every saved state, newest first', async ({ page }) => {
    await checkpoint(page, 'Alpha');
    await checkpoint(page, 'Bravo');

    await page.getByRole('button', { name: 'Version history' }).click();
    await expect(
      panel(page).getByRole('heading', { name: 'Version history' }),
    ).toBeVisible();
    await expect(entries(page)).toHaveCount(3);
    await expect(entries(page).nth(0)).toContainText('Current');
    await expect(entries(page).nth(0)).toContainText('Edited');
    await expect(entries(page).nth(0)).toContainText('Grace Hopper');
    await expect(entries(page).nth(1)).toContainText('Edited');
    await expect(entries(page).nth(2)).toContainText('Created');
    await expect(panel(page).getByText('Current')).toHaveCount(1);

    // The list follows along while the panel stays open.
    await checkpoint(page, 'Charlie');
    await expect(entries(page)).toHaveCount(4);
    await expect(entries(page).nth(0)).toContainText('Current');

    await page.getByRole('button', { name: 'Close version history' }).click();
    await expect(panel(page)).toBeHidden();
  });

  test('previews an old version without changing the diagram', async ({
    page,
  }) => {
    await checkpoint(page, 'Alpha');
    await checkpoint(page, 'Bravo');
    await page.getByRole('button', { name: 'Version history' }).click();
    await expect(entries(page)).toHaveCount(3);

    await entries(page).nth(1).getByRole('button').click();
    await expect(banner(page)).toContainText('by Grace Hopper');
    await expect(banner(page)).toContainText('Nothing has been changed yet');
    await expect(drawing(page)).toContainText('Alpha step');
    await expect(source(page)).toContainText('Alpha step');
    // Looking, not editing: the source and the toolbar are locked.
    await expect(source(page)).toHaveAttribute('contenteditable', 'false');
    await expect(
      page.getByRole('button', { name: /^Diagram theme:/ }),
    ).toBeDisabled();
    await expect(entries(page).nth(1).getByRole('button')).toHaveAttribute(
      'aria-current',
      'true',
    );

    // The original template is still reachable too.
    await entries(page).nth(2).getByRole('button').click();
    await expect(drawing(page)).toContainText('Request received');

    await banner(page).getByRole('button', { name: 'Back to current' }).click();
    await expect(banner(page)).toBeHidden();
    await expect(drawing(page)).toContainText('Bravo step');
    await expect(source(page)).toHaveAttribute('contenteditable', 'true');

    // Nothing was written by all that looking around.
    await page.reload();
    await expect(drawing(page)).toContainText('Bravo step');
    await page.getByRole('button', { name: 'Version history' }).click();
    await expect(entries(page)).toHaveCount(3);
  });

  test('restores an old version as a new entry and keeps the rest', async ({
    page,
  }) => {
    await checkpoint(page, 'Alpha');
    await checkpoint(page, 'Bravo');
    await page.getByRole('button', { name: 'Version history' }).click();
    await entries(page).nth(1).getByRole('button').click();
    await expect(drawing(page)).toContainText('Alpha step');

    await banner(page)
      .getByRole('button', { name: 'Restore this version' })
      .click();
    await expect(page.getByText('Version restored')).toBeVisible();
    await expect(banner(page)).toBeHidden();
    await expect(drawing(page)).toContainText('Alpha step');
    await expect(source(page)).toContainText('Alpha step');
    await expect(source(page)).toHaveAttribute('contenteditable', 'true');
    await expectSaved(page);

    // History only ever grows: the restore sits on top of what was there.
    await expect(entries(page)).toHaveCount(4);
    await expect(entries(page).nth(0)).toContainText('Restored');
    await expect(entries(page).nth(0)).toContainText('Current');

    // "Bravo" was not lost — it can be brought back the same way.
    await entries(page).nth(1).getByRole('button').click();
    await expect(drawing(page)).toContainText('Bravo step');
    await banner(page).getByRole('button', { name: 'Back to current' }).click();

    // Editing carries on from the restored state, and it survives a reload.
    await checkpoint(page, 'Delta');
    await expect(entries(page)).toHaveCount(5);
    await page.reload();
    await expect(drawing(page)).toContainText('Delta step');
  });

  test('pressing save twice does not pile up identical versions', async ({
    page,
  }) => {
    await checkpoint(page, 'Alpha');
    await source(page).press('ControlOrMeta+s');
    await source(page).press('ControlOrMeta+s');
    await page.getByRole('button', { name: 'Version history' }).click();
    await expect(entries(page)).toHaveCount(2);
  });
});
