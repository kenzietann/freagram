import { type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';

/** Opens the gallery and creates a diagram; ends on the editor page. */
async function createFromTemplate(page: Page, template: string): Promise<void> {
  await page.getByRole('button', { name: 'New diagram' }).first().click();
  const gallery = page.getByRole('dialog', { name: 'New diagram' });
  await gallery
    .getByRole('button', { name: new RegExp(`^${template}`) })
    .click();
  await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
}

async function backToDashboard(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'All diagrams' }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'All diagrams' }),
  ).toBeVisible();
}

async function createFolder(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New folder', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: /New folder/ });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('button', { name: 'Create folder' }).click();
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
}

const card = (page: Page, title: string) =>
  page.locator('fg-diagram-card').filter({ hasText: title });

async function cardAction(
  page: Page,
  title: string,
  action: string | RegExp,
): Promise<void> {
  await page.getByRole('button', { name: `Actions for ${title}` }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

test.describe('dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
  });

  test('create from a template, edit, save and find it again', async ({
    page,
  }) => {
    await expect(
      page.getByRole('heading', { name: 'Create your first diagram' }),
    ).toBeVisible();

    await createFromTemplate(page, 'Sequence diagram');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Saving a diagram' }),
    ).toBeVisible();

    const source = page.getByLabel('Mermaid source');
    await expect(source).toHaveValue(/^sequenceDiagram/);
    await source.fill(
      'sequenceDiagram\n    Zebra->>Yak: unmistakable marker\n',
    );
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved' }),
    ).toBeVisible();
    await expect(page.getByText('Version 2')).toBeVisible();

    await backToDashboard(page);
    await expect(card(page, 'Saving a diagram')).toBeVisible();
    await expect(card(page, 'Saving a diagram')).toContainText(
      'Sequence diagram',
    );

    // Search looks inside the Mermaid source, not just at titles.
    await page
      .getByLabel('Search diagrams by title or content')
      .fill('unmistakable marker');
    await expect(card(page, 'Saving a diagram')).toBeVisible();
    await page
      .getByLabel('Search diagrams by title or content')
      .fill('no such thing anywhere');
    await expect(
      page.getByRole('heading', { name: 'No matches' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(card(page, 'Saving a diagram')).toBeVisible();

    // The edit survived a reload.
    await card(page, 'Saving a diagram').getByRole('link').click();
    await expect(page.getByLabel('Mermaid source')).toHaveValue(
      /unmistakable marker/,
    );
  });

  test('a blank diagram and every template category can be created', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'New diagram' }).first().click();
    const gallery = page.getByRole('dialog', { name: 'New diagram' });
    // One template per Mermaid diagram type, plus "Blank".
    await expect(gallery.getByRole('listitem')).toHaveCount(32);

    await gallery.getByLabel('Search templates').fill('gantt');
    await expect(gallery.getByRole('listitem')).toHaveCount(1);
    await gallery.getByLabel('Search templates').fill('');
    await gallery.getByRole('button', { name: /^Blank diagram/ }).click();

    await expect(page).toHaveURL(/\/d\//);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Untitled diagram' }),
    ).toBeVisible();
    await expect(page.getByLabel('Mermaid source')).toHaveValue(
      /^flowchart TD/,
    );
  });

  test('rename, favourite and duplicate from the card menu', async ({
    page,
  }) => {
    await createFromTemplate(page, 'Flowchart');
    await backToDashboard(page);

    await cardAction(page, 'Request flow', 'Rename…');
    const dialog = page.getByRole('dialog', { name: 'Rename diagram' });
    await dialog.getByLabel('Title').fill('Order flow');
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await expect(card(page, 'Order flow')).toBeVisible();

    await page
      .getByRole('button', { name: 'Add to favourites: Order flow' })
      .click();
    await page.getByRole('link', { name: 'Favourites' }).click();
    await expect(card(page, 'Order flow')).toBeVisible();
    // Un-starring removes it from this view straight away.
    await page
      .getByRole('button', { name: 'Remove from favourites: Order flow' })
      .click();
    await expect(
      page.getByRole('heading', { name: 'No favourites yet' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'All diagrams' }).first().click();
    await cardAction(page, 'Order flow', 'Duplicate');
    await expect(card(page, 'Order flow (copy)')).toBeVisible();
    await expect(page.locator('fg-diagram-card')).toHaveCount(2);
  });

  test('organise diagrams in nested folders', async ({ page }) => {
    await createFolder(page, 'Work');
    await page.getByRole('button', { name: 'Actions for folder Work' }).click();
    await page.getByRole('menuitem', { name: 'New folder inside…' }).click();
    const nested = page.getByRole('dialog', { name: /New folder in/ });
    await nested.getByLabel('Name').fill('Specs');
    await nested.getByRole('button', { name: 'Create folder' }).click();
    await expect(
      page.getByRole('link', { name: 'Specs', exact: true }),
    ).toBeVisible();

    // A second folder with the same name next to the first is refused.
    await page.getByRole('button', { name: 'New folder', exact: true }).click();
    const duplicate = page.getByRole('dialog', { name: 'New folder' });
    await duplicate.getByLabel('Name').fill('work');
    await duplicate.getByRole('button', { name: 'Create folder' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'already exists here' }),
    ).toBeVisible();

    // Create a diagram inside "Work"...
    await page.getByRole('link', { name: 'Work', exact: true }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Work' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'This folder is empty' }),
    ).toBeVisible();
    await createFromTemplate(page, 'Mindmap');
    await page.goBack();
    await expect(card(page, 'Product map')).toBeVisible();
    await expect(page.getByLabel('Folder path')).toContainText('Work');

    // ...and move it into "Specs" with the picker.
    await cardAction(page, 'Product map', 'Move to…');
    const picker = page.getByRole('dialog', { name: /Move “Product map”/ });
    await picker.getByRole('radio', { name: 'Specs' }).check();
    await picker.getByRole('button', { name: 'Move here' }).click();
    await expect(
      page.getByRole('heading', { name: 'This folder is empty' }),
    ).toBeVisible();

    await page
      .getByRole('link', { name: /^Specs/ })
      .first()
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Specs' }),
    ).toBeVisible();
    await expect(card(page, 'Product map')).toBeVisible();
    await expect(page).toHaveTitle('Specs — Freagram');
  });

  test('a diagram can be dragged onto a folder', async ({ page }) => {
    await createFolder(page, 'Archive');
    await createFromTemplate(page, 'Pie chart');
    await backToDashboard(page);

    await card(page, 'Where the time goes').dragTo(
      page.getByRole('link', { name: 'Archive', exact: true }),
    );
    await expect(
      page.getByRole('status').filter({ hasText: 'Moved to Archive' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Archive', exact: true }).click();
    await expect(card(page, 'Where the time goes')).toBeVisible();
  });

  test('deleting a folder moves its diagrams to the trash', async ({
    page,
  }) => {
    await createFolder(page, 'Old stuff');
    await page.getByRole('link', { name: 'Old stuff', exact: true }).click();
    await createFromTemplate(page, 'Timeline');
    await page.goBack();
    await expect(card(page, 'Project milestones')).toBeVisible();

    await page
      .getByRole('button', { name: 'Actions for folder Old stuff' })
      .click();
    await page.getByRole('menuitem', { name: 'Delete folder…' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('moved to the trash');
    await confirm.getByRole('button', { name: 'Delete folder' }).click();

    // Viewing a folder that just disappeared: back to the top.
    await expect(
      page.getByRole('heading', { level: 1, name: 'All diagrams' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Old stuff', exact: true }),
    ).toHaveCount(0);
    await expect(page.locator('fg-diagram-card')).toHaveCount(0);

    await page.getByRole('link', { name: 'Trash' }).click();
    await expect(card(page, 'Project milestones')).toBeVisible();
  });

  test('trash, restore, delete permanently and empty the trash', async ({
    page,
  }) => {
    for (const template of ['Flowchart', 'Pie chart', 'Git graph']) {
      await createFromTemplate(page, template);
      await backToDashboard(page);
    }
    await expect(page.locator('fg-diagram-card')).toHaveCount(3);

    for (const title of [
      'Request flow',
      'Where the time goes',
      'Release branches',
    ]) {
      await cardAction(page, title, 'Move to trash');
      await expect(card(page, title)).toHaveCount(0);
    }
    await expect(
      page.getByRole('heading', { name: 'Create your first diagram' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Trash' }).click();
    await expect(page.getByText('can be restored for 30 days')).toBeVisible();
    await expect(page.locator('fg-diagram-card')).toHaveCount(3);
    await expect(card(page, 'Request flow')).toContainText('30 days left');

    // Restore one...
    await cardAction(page, 'Request flow', 'Restore');
    await expect(card(page, 'Request flow')).toHaveCount(0);

    // ...delete one for good (and only after confirming)...
    await cardAction(page, 'Where the time goes', 'Delete permanently…');
    const confirm = page.getByRole('alertdialog');
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(card(page, 'Where the time goes')).toBeVisible();
    await cardAction(page, 'Where the time goes', 'Delete permanently…');
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Delete permanently' })
      .click();
    await expect(card(page, 'Where the time goes')).toHaveCount(0);

    // ...and empty what is left.
    await page.getByRole('button', { name: 'Empty trash' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Empty trash' })
      .click();
    await expect(
      page.getByRole('heading', { name: 'The trash is empty' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'All diagrams' }).first().click();
    await expect(page.locator('fg-diagram-card')).toHaveCount(1);
    await expect(card(page, 'Request flow')).toBeVisible();
  });

  test('layout and sort order are remembered', async ({ page }) => {
    await createFromTemplate(page, 'Flowchart');
    await backToDashboard(page);
    await createFromTemplate(page, 'Class diagram');
    await backToDashboard(page);

    await page.getByRole('button', { name: 'List view' }).click();
    await page.getByLabel('Sort by').selectOption({ label: 'Title A–Z' });
    await expect(page.locator('fg-diagram-card .title').first()).toHaveText(
      'Domain model',
    );

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'List view' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Sort by')).toHaveValue('title:asc');
    await expect(page.locator('fg-diagram-card .title').first()).toHaveText(
      'Domain model',
    );
  });
});

test.describe('isolation in the UI', () => {
  test("one user's diagrams and folders are invisible to another", async ({
    browser,
  }) => {
    const aliceContext = await browser.newContext();
    const malloryContext = await browser.newContext();
    const alice = await aliceContext.newPage();
    const mallory = await malloryContext.newPage();

    await signIn(alice, newIdentity('Alice'));
    await createFolder(alice, 'Board');
    await createFromTemplate(alice, 'Flowchart');
    const secretUrl = alice.url();

    await signIn(mallory, newIdentity('Mallory'));
    await expect(
      mallory.getByRole('heading', { name: 'Create your first diagram' }),
    ).toBeVisible();
    await expect(
      mallory.getByRole('link', { name: 'Board', exact: true }),
    ).toHaveCount(0);

    // Even with the exact address, there is nothing to see.
    await mallory.goto(secretUrl);
    await expect(
      mallory
        .getByRole('alert')
        .filter({ hasText: 'does not exist, or you do not have access' }),
    ).toBeVisible();
    await expect(mallory.getByLabel('Mermaid source')).toHaveCount(0);

    await aliceContext.close();
    await malloryContext.close();
  });
});
