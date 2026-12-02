import { type Locator, type Page, expect, test } from '@playwright/test';
import {
  agreeAndContinue,
  answerConsent,
  newIdentity,
  signIn,
} from './support/auth';
import { mailTo } from './support/mail';
import {
  createFromTemplate,
  drawing,
  expectSaved,
  setSource,
  source,
} from './support/editor';
import { downloadFrom, inspectSvg } from './support/files';
import { newPerson, newVisitor } from './support/people';

const PLAN = 'flowchart TD\n    idea[Bright idea] --> launch[Launch day]\n';

const shareDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: /^Share “/ });
const people = (dialog: Locator): Locator =>
  dialog
    .getByRole('list', { name: 'People with access' })
    .getByRole('listitem');
const card = (page: Page, title: string): Locator =>
  page.locator('fg-diagram-card').filter({ hasText: title });

/** Signs in as the owner and leaves them in the editor of a named diagram. */
async function ownerWithDiagram(page: Page, title: string): Promise<void> {
  await signIn(page, newIdentity('Alice Owner'));
  await createFromTemplate(page, 'Flowchart');
  await page.getByLabel('Diagram title').fill(title);
  await page.getByLabel('Diagram title').press('Enter');
  await setSource(page, PLAN);
  await expect(drawing(page)).toContainText('Launch day');
  await expectSaved(page);
}

async function openShare(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const dialog = shareDialog(page);
  await expect(dialog.getByLabel('Email address to invite')).toBeFocused();
  return dialog;
}

async function invite(
  dialog: Locator,
  email: string,
  role: 'Can view' | 'Can edit',
): Promise<void> {
  await dialog.getByLabel('Email address to invite').fill(email);
  await dialog.getByLabel('What the invited person can do').selectOption({
    label: role,
  });
  await dialog.getByRole('button', { name: 'Invite' }).click();
  await expect(dialog.getByLabel('Email address to invite')).toHaveValue('');
}

/** Creates a link in the open share dialog and returns its address. */
async function createLink(
  dialog: Locator,
  role: 'Can view' | 'Can edit',
): Promise<string> {
  await dialog
    .getByLabel('What people with the new link can do')
    .selectOption({ label: role });
  await dialog.getByRole('button', { name: 'Create link' }).click();
  const address = dialog.getByRole('textbox', { name: `${role} link` });
  await expect(address).toHaveValue(/\/s\/[A-Za-z0-9_-]{43}$/);
  return address.inputValue();
}

test.describe('sharing', () => {
  test('create → edit → share → view: a link shows the diagram to anyone', async ({
    page,
    browser,
  }) => {
    await ownerWithDiagram(page, 'Launch plan');
    const dialog = await openShare(page);
    await expect(dialog).toContainText('No links yet');
    const link = await createLink(dialog, 'Can view');
    await expect(dialog).toContainText('Never expires');

    // Someone without an account opens the link.
    const visitor = await newVisitor(browser);
    await visitor.page.goto(link);
    await expect(
      visitor.page.getByRole('heading', { level: 1, name: 'Launch plan' }),
    ).toBeVisible();
    await expect(visitor.page).toHaveTitle('Launch plan — Freagram');
    await expect(drawing(visitor.page)).toContainText('Bright idea');
    await expect(visitor.page.getByText('View only')).toBeVisible();
    // Read-only: there is no source editor and no title field on this page.
    await expect(source(visitor.page)).toHaveCount(0);
    await expect(visitor.page.getByLabel('Diagram title')).toHaveCount(0);
    await expect(visitor.page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    );

    // Pan and zoom work as in the editor.
    const zoomIn = visitor.page.getByRole('button', { name: 'Zoom in' });
    const level = visitor.page.locator('fg-diagram-canvas .control--level');
    const before = await level.textContent();
    await zoomIn.click();
    await expect(level).not.toHaveText(before ?? '');

    // …and so does export.
    await visitor.page.getByRole('button', { name: 'Export' }).click();
    await visitor.page.getByRole('menuitem', { name: 'SVG…' }).click();
    const exportDialog = visitor.page.getByRole('dialog', {
      name: 'Export diagram',
    });
    const file = await downloadFrom(visitor.page, () =>
      exportDialog.getByRole('button', { name: 'Download' }).click(),
    );
    expect(file.name).toBe('launch-plan.svg');
    const svg = await inspectSvg(visitor.page, file.bytes.toString('utf8'));
    expect(svg.wellFormed).toBe(true);
    expect(svg.text).toContain('Launch day');

    // What the owner changes is what the next visitor sees.
    await dialog.getByRole('button', { name: 'Done' }).click();
    await setSource(page, PLAN.replace('Launch day', 'Launch week'));
    await expect(drawing(page)).toContainText('Launch week');
    await expectSaved(page);
    await visitor.page.reload();
    await expect(drawing(visitor.page)).toContainText('Launch week');
    await visitor.context.close();
  });

  test('a revoked link stops working, and a mistyped one says so', async ({
    page,
    browser,
  }) => {
    await ownerWithDiagram(page, 'Short-lived');
    const dialog = await openShare(page);
    const link = await createLink(dialog, 'Can view');

    const visitor = await newVisitor(browser);
    await visitor.page.goto(link);
    await expect(drawing(visitor.page)).toContainText('Bright idea');

    await dialog
      .getByRole('button', { name: 'Revoke the Can view link' })
      .click();
    const confirm = page.getByRole('alertdialog', {
      name: 'Revoke this link?',
    });
    await expect(confirm).toContainText('stops working immediately');
    await confirm.getByRole('button', { name: 'Revoke link' }).click();
    await expect(page.getByText('Link revoked')).toBeVisible();
    await expect(dialog).toContainText('No links yet');
    // Focus is not lost with the row that disappeared.
    await expect(
      dialog.getByRole('button', { name: 'Create link' }),
    ).toBeFocused();

    await visitor.page.reload();
    await expect(
      visitor.page.getByRole('heading', {
        name: 'This link is no longer active',
      }),
    ).toBeVisible();
    await expect(visitor.page.getByText('Bright idea')).toHaveCount(0);

    await visitor.page.goto(`${link.slice(0, -6)}`);
    await expect(
      visitor.page.getByRole('heading', {
        name: 'This link does not lead anywhere',
      }),
    ).toBeVisible();
    await visitor.context.close();
  });

  test('invite by email: view, then edit, then removed', async ({
    page,
    browser,
  }) => {
    const bob = await newPerson(browser, 'Bob Builder');
    await ownerWithDiagram(page, 'Team roadmap');
    const editorUrl = page.url();

    // Nothing is shared yet: the address leads nowhere for Bob.
    await bob.page.goto(editorUrl);
    await expect(
      bob.page.getByRole('heading', { name: 'Diagram not found' }),
    ).toBeVisible();

    let dialog = await openShare(page);
    await invite(dialog, bob.identity.email, 'Can view');
    // The same answer as for an address without an account: inviting does
    // not tell Alice whether Bob uses Freagram.
    await expect(page.getByText(/^Invitation saved\./)).toBeVisible();
    await expect(people(dialog)).toHaveCount(2);
    await expect(people(dialog).nth(0)).toContainText('Alice Owner (you)');
    await expect(people(dialog).nth(0)).toContainText('Owner');
    await expect(people(dialog).nth(1)).toContainText(bob.identity.email);
    await expect(people(dialog).nth(1)).toContainText('Invited');
    await expect(people(dialog).nth(1)).not.toContainText('Bob Builder');

    // Bob finds it under "Shared with me", view only.
    await bob.page.goto('/');
    await expect(card(bob.page, 'Team roadmap')).toHaveCount(0);
    await bob.page.getByRole('link', { name: 'Shared with me' }).click();
    await expect(
      bob.page.getByRole('heading', { level: 1, name: 'Shared with me' }),
    ).toBeVisible();
    await expect(card(bob.page, 'Team roadmap')).toContainText(
      'shared by Alice Owner',
    );
    await expect(card(bob.page, 'Team roadmap')).toContainText('View only');
    await card(bob.page, 'Team roadmap')
      .getByRole('link', { name: 'Team roadmap' })
      .click();
    await expect(drawing(bob.page)).toContainText('Launch day');
    await expect(bob.page.getByText('Shared by Alice Owner')).toBeVisible();
    await expect(bob.page.locator('fg-save-status')).toHaveText('View only');
    await expect(source(bob.page)).toHaveAttribute('contenteditable', 'false');
    await expect(
      bob.page.getByRole('button', { name: 'Share', exact: true }),
    ).toHaveCount(0);
    await expect(
      bob.page.getByRole('button', { name: 'Version history' }),
    ).toHaveCount(0);

    // Once Bob has opened it, Alice sees who he is.
    await dialog.getByRole('button', { name: 'Done' }).click();
    dialog = await openShare(page);
    await expect(people(dialog).nth(1)).toContainText('Bob Builder');
    await expect(people(dialog).nth(1)).toContainText(bob.identity.email);

    // Alice lets him edit.
    await dialog.getByLabel('What Bob Builder can do').selectOption({
      label: 'Can edit',
    });
    await expect(dialog.getByLabel('What Bob Builder can do')).toBeEnabled();
    await bob.page.reload();
    await expect(source(bob.page)).toHaveAttribute('contenteditable', 'true');
    await setSource(bob.page, PLAN.replace('Bright idea', 'Bob was here'));
    await expect(drawing(bob.page)).toContainText('Bob was here');
    await expectSaved(bob.page);

    // His change is in Alice's diagram, under his name in the history.
    await dialog.getByRole('button', { name: 'Done' }).click();
    await page.reload();
    await expect(drawing(page)).toContainText('Bob was here');
    await page.getByRole('button', { name: 'Version history' }).click();
    await expect(
      page.locator('fg-history-panel').getByRole('listitem').first(),
    ).toContainText('Bob Builder');

    // And when she removes him, it is gone for him.
    const again = await openShare(page);
    await again.getByRole('button', { name: 'Remove Bob Builder' }).click();
    await expect(
      page.getByText('Bob Builder no longer has access'),
    ).toBeVisible();
    await expect(people(again)).toHaveCount(1);
    await bob.page.reload();
    await expect(
      bob.page.getByRole('heading', { name: 'Diagram not found' }),
    ).toBeVisible();
    await bob.page.goto('/shared');
    await expect(
      bob.page.getByRole('heading', {
        name: 'Nothing has been shared with you yet',
      }),
    ).toBeVisible();
    await bob.context.close();
  });

  test('an invitation waits for someone who has no account yet', async ({
    page,
    browser,
  }) => {
    await ownerWithDiagram(page, 'Welcome pack');
    const newcomer = newIdentity('Nina Newcomer');

    const dialog = await openShare(page);
    await invite(dialog, newcomer.email, 'Can edit');
    await expect(page.getByText(/^Invitation saved\./)).toBeVisible();
    await expect(people(dialog).nth(1)).toContainText(newcomer.email);
    await expect(people(dialog).nth(1)).toContainText('Invited');

    // Nina gets an email, with a link to the diagram.
    await expect
      .poll(async () =>
        (await mailTo(newcomer.email)).map((mail) => mail.subject),
      )
      .toEqual(['A diagram was shared with you on Freagram']);
    expect((await mailTo(newcomer.email))[0].text).toContain('“Welcome pack”');
    expect((await mailTo(newcomer.email))[0].text).toMatch(/\/d\/[0-9a-f-]+/);
    // Inviting her again with the same role sends nothing more.
    await invite(dialog, newcomer.email, 'Can edit');
    expect(await mailTo(newcomer.email)).toHaveLength(1);

    // An obviously wrong address is caught before it is sent anywhere.
    await dialog.getByLabel('Email address to invite').fill('not-an-address');
    await dialog.getByRole('button', { name: 'Invite' }).click();
    await expect(dialog.getByRole('alert').first()).toContainText(
      'Enter an email address',
    );
    await expect(people(dialog)).toHaveCount(2);

    // The first time Nina signs in, the diagram is waiting for her.
    const visitor = await newVisitor(browser);
    await signIn(visitor.page, newcomer, 'github');
    await visitor.page.getByRole('link', { name: 'Shared with me' }).click();
    await expect(card(visitor.page, 'Welcome pack')).toContainText('Can edit');
    await card(visitor.page, 'Welcome pack')
      .getByRole('link', { name: 'Welcome pack' })
      .click();
    await expect(drawing(visitor.page)).toBeVisible();

    // For Alice she is now a person, not a pending address.
    await dialog.getByRole('button', { name: 'Done' }).click();
    const again = await openShare(page);
    await expect(people(again).nth(1)).toContainText('Nina Newcomer');
    await expect(people(again).nth(1)).not.toContainText('Invited');
    await visitor.context.close();
  });

  test('an edit link: sign in to edit, then leave again', async ({
    page,
    browser,
  }) => {
    await ownerWithDiagram(page, 'Open workshop');
    const dialog = await openShare(page);
    const link = await createLink(dialog, 'Can edit');
    await expect(
      page.getByText('Link created. Signed-in people who have it can edit.'),
    ).toBeVisible();

    // Without an account the link only shows the diagram…
    const carol = await newVisitor(browser);
    const identity = newIdentity('Carol Visitor');
    await carol.page.goto(link);
    await expect(carol.page.getByText('Shared for editing')).toBeVisible();
    await expect(drawing(carol.page)).toContainText('Bright idea');
    await expect(source(carol.page)).toHaveCount(0);

    // …and signing in leads straight into the editor.
    await carol.page.getByRole('link', { name: 'Sign in to edit' }).click();
    await carol.page
      .getByRole('link', { name: 'Continue with Google' })
      .click();
    await answerConsent(carol.page, identity);
    // New here: the privacy policy first, then on to the diagram.
    await agreeAndContinue(carol.page, identity);
    await expect(carol.page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
    await expect(drawing(carol.page)).toContainText('Bright idea');
    await expect(source(carol.page)).toHaveAttribute('contenteditable', 'true');
    await setSource(carol.page, PLAN.replace('Launch day', 'Carol joined'));
    await expect(drawing(carol.page)).toContainText('Carol joined');
    await expectSaved(carol.page);

    // The owner sees who came in through the link.
    await dialog.getByRole('button', { name: 'Done' }).click();
    const again = await openShare(page);
    await expect(again).toContainText(
      'Opened in their account by Carol Visitor',
    );

    // Carol has it in her list now, and can take it out again.
    await carol.page
      .getByRole('link', { name: 'Back to diagrams shared with you' })
      .click();
    await expect(card(carol.page, 'Open workshop')).toContainText('Can edit');
    await carol.page
      .getByRole('button', { name: 'Actions for Open workshop' })
      .click();
    await carol.page
      .getByRole('menuitem', { name: 'Remove from my list…' })
      .click();
    await carol.page
      .getByRole('dialog', { name: /^Remove “Open workshop”/ })
      .getByRole('button', { name: 'Remove' })
      .click();
    await expect(card(carol.page, 'Open workshop')).toHaveCount(0);
    await carol.context.close();
  });

  test('a signed-in visitor can keep a view link, or copy the diagram', async ({
    page,
    browser,
  }) => {
    await ownerWithDiagram(page, 'Reference architecture');
    const dialog = await openShare(page);
    const link = await createLink(dialog, 'Can view');

    const dan = await newPerson(browser, 'Dan Reader');
    await dan.page.goto(link);
    await expect(drawing(dan.page)).toContainText('Bright idea');
    await dan.page
      .getByRole('button', { name: 'Keep in “Shared with me”' })
      .click();
    await expect(dan.page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
    await expect(dan.page.locator('fg-save-status')).toHaveText('View only');

    await dan.page
      .getByRole('link', { name: 'Back to diagrams shared with you' })
      .click();
    await dan.page
      .getByRole('button', { name: 'Actions for Reference architecture' })
      .click();
    await dan.page
      .getByRole('menuitem', { name: 'Make a copy of my own' })
      .click();
    await expect(
      dan.page.getByText('Created “Reference architecture (copy)”'),
    ).toBeVisible();
    await dan.page.getByRole('link', { name: 'All diagrams' }).click();
    await card(dan.page, 'Reference architecture (copy)')
      .getByRole('link')
      .click();
    // His copy is his: fully editable.
    await expect(source(dan.page)).toHaveAttribute('contenteditable', 'true');
    await expect(
      dan.page.getByRole('button', { name: 'Share', exact: true }),
    ).toBeVisible();
    await dan.context.close();
  });
});
