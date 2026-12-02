import { type Locator, type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  backToDashboard,
  createFromTemplate,
  expectSaved,
  source,
} from './support/editor';

const canvas = (page: Page): Locator =>
  page.getByRole('group', { name: 'Diagram canvas' });

const code = (page: Page) => source(page).textContent();

test.describe('new diagrams, clearing and shortcuts', () => {
  test('an empty diagram starts with nothing on it', async ({ page }) => {
    await signIn(page, newIdentity());
    await page.getByRole('button', { name: 'New diagram' }).first().click();
    await page
      .getByRole('dialog', { name: 'New diagram' })
      .getByRole('button', { name: /^Empty diagram/ })
      .click();
    await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
    await expect(source(page)).toHaveText('flowchart TD');
  });

  test('a diagram is built from the keyboard, then cleared after asking', async ({
    page,
  }) => {
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Blank diagram');
    await expectSaved(page);

    // N adds a node; Shift and a number gives it a shape.
    await canvas(page).click({ position: { x: 8, y: 8 } });
    await canvas(page).press('n');
    await expect.poll(() => code(page)).toContain('New node');
    // The new node is selected once it is drawn.
    await expect(
      page.getByRole('toolbar', { name: 'Edit the diagram' }),
    ).toContainText('New node');
    await canvas(page).press('Shift+Digit4');
    await expect.poll(() => code(page)).toMatch(/\{New node\}/);

    // The shape menu shows a picture of every shape, and its keys.
    await canvas(page).press('s');
    await expect(page.getByRole('menuitemradio').first()).toBeFocused();
    const pill = page.getByRole('menuitemradio', { name: /Pill/ });
    await expect(pill.locator('fg-shape-icon svg')).toBeVisible();
    await expect(pill.locator('fg-keys')).toContainText('3');
    await page.keyboard.press('Escape');

    // Clear all asks first; cancelling keeps everything.
    await page.getByRole('button', { name: 'Clear all' }).click();
    const ask = page.getByRole('alertdialog', {
      name: 'Clear the whole diagram?',
    });
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(source(page)).toContainText('New node');

    await page.getByRole('button', { name: 'Clear all' }).click();
    await ask.getByRole('button', { name: 'Clear all' }).click();
    await expect(source(page)).toHaveText('flowchart TD');
    await expect(
      page.getByRole('button', { name: 'Clear all' }),
    ).toBeDisabled();
    await expectSaved(page);

    // And Undo brings it all back.
    await canvas(page).focus();
    await canvas(page).press('ControlOrMeta+z');
    await expect(source(page)).toContainText('New node');
  });

  test('? lists the shortcuts, and a shortcut can be given other keys', async ({
    page,
  }) => {
    await signIn(page, newIdentity());
    await page.keyboard.press('Shift+Slash');
    const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(list).toBeVisible();
    await expect(list.getByText('Add a node', { exact: true })).toBeVisible();
    await list.getByRole('button', { name: 'Change shortcuts' }).click();
    await expect(page).toHaveURL(/\/settings\/shortcuts$/);

    await page
      .getByRole('button', { name: 'Change the keys for “Add a node”' })
      .click();
    await expect(page.getByText('Press the new keys…')).toBeVisible();
    await page.keyboard.press('KeyA');
    // A is free on the canvas: no warning. G is "Group"'s: a warning.
    await expect(page.getByText(/Same keys as/)).toHaveCount(0);
    await page
      .getByRole('button', { name: 'Change the keys for “Add a node”' })
      .click();
    await page.keyboard.press('KeyG');
    // Both of them say so.
    await expect(page.getByText(/Same keys as/)).toHaveCount(2);
    await page
      .getByRole('button', { name: 'Change the keys for “Add a node”' })
      .click();
    await page.keyboard.press('KeyA');

    // The editor uses the new keys at once, and its tooltips say so.
    await page.goto('/');
    await createFromTemplate(page, 'Blank diagram');
    await expect(
      page.getByRole('button', { name: 'Add node' }),
    ).toHaveAttribute('title', 'Add a node (A)');
    await canvas(page).click({ position: { x: 8, y: 8 } });
    await canvas(page).press('n');
    await canvas(page).press('a');
    await expect.poll(() => code(page)).toContain('New node');

    // Put back as it was.
    await page.goto('/settings/shortcuts');
    await page.getByRole('button', { name: 'Put back every shortcut' }).click();
    await expect(
      page.getByRole('button', { name: 'Put back every shortcut' }),
    ).toBeDisabled();
  });

  test('the dashboard shows a picture of each diagram', async ({ page }) => {
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');
    await expectSaved(page);
    await backToDashboard(page);
    const picture = page.locator('fg-diagram-card .preview__picture').first();
    await expect(picture).toHaveClass(/is-loaded/);
    expect(
      await picture.evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBeGreaterThan(0);
    await expect(page.locator('fg-diagram-card .preview__code')).toHaveCount(0);

    // N makes a new diagram from the dashboard.
    await page.keyboard.press('n');
    await expect(
      page.getByRole('dialog', { name: 'New diagram' }),
    ).toBeVisible();
  });

  test('templates are written in the chosen language', async ({ page }) => {
    await signIn(page, newIdentity());
    await page.goto('/settings/appearance');
    await page.getByRole('combobox', { name: 'Language' }).selectOption('ja');
    await page.goto('/');
    await page
      .getByRole('button', { name: '新規ダイアグラム' })
      .first()
      .click();
    const gallery = page.getByRole('dialog', { name: '新規ダイアグラム' });
    await expect(
      gallery.getByRole('button', { name: /^フローチャート/ }),
    ).toContainText('手順、分岐、そしてその間の経路。');
    await gallery.getByRole('button', { name: /^フローチャート/ }).click();
    const japanese = page.getByRole('textbox', { name: 'Mermaid ソース' });
    await expect(japanese).toContainText('リクエスト受信');
    await expect(japanese).toContainText('auth{サインイン済み？}');
    await expect(
      page.getByRole('textbox', { name: 'ダイアグラムのタイトル' }),
    ).toHaveValue('リクエストの流れ');
  });
});
