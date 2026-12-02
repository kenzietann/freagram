import { type Locator, type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  boxOf,
  createFromTemplate,
  csrfToken,
  diagramIdOf,
  drawing,
  expectSaved,
  setSource,
  source,
} from './support/editor';
import { type Person, newPerson } from './support/people';

const PLAN = 'flowchart TD\n    idea[Bright idea] --> launch[Launch day]\n';

const saveStatus = (page: Page): Locator => page.locator('fg-save-status');
/** The avatars of the other people in the diagram (a button that lists them). */
const others = (page: Page): Locator => page.locator('fg-presence .faces');
/** Somebody else's caret in the code editor, with their name on it. */
const caretOf = (page: Page, name: string): Locator =>
  page.locator('.cm-ySelectionCaret').filter({ hasText: name });

/** Signs Alice in and leaves her in the editor of a diagram with `PLAN`. */
async function aliceWithPlan(page: Page): Promise<string> {
  await signIn(page, newIdentity('Alice Owner'));
  await createFromTemplate(page, 'Flowchart');
  await setSource(page, PLAN);
  await expect(drawing(page)).toContainText('Launch day');
  await expectSaved(page);
  return diagramIdOf(page);
}

/** Gives a person access (the share dialog has its own tests). */
async function share(
  owner: Page,
  id: string,
  person: Person,
  role: 'editor' | 'viewer',
): Promise<void> {
  const response = await owner.request.post(
    `/api/v1/diagrams/${id}/collaborators`,
    {
      headers: { 'X-CSRF-Token': await csrfToken(owner) },
      data: { email: person.identity.email, role },
    },
  );
  expect(response.status()).toBe(201);
}

/**
 * Adds text at the very end of the source. Inserted the way a paste is, so
 * that the editor's auto-indent has no say in what the text ends up being.
 */
async function typeAtEnd(page: Page, text: string): Promise<void> {
  await source(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(text);
}

/** What the server has stored for the diagram. */
async function storedCode(page: Page, id: string): Promise<string> {
  const response = await page.request.get(`/api/v1/diagrams/${id}`);
  return ((await response.json()) as { code: string }).code;
}

test.describe('editing together, live', () => {
  test('two people edit the same diagram and see each other’s changes, cursors and names', async ({
    page: alice,
    browser,
  }) => {
    const id = await aliceWithPlan(alice);
    const bob = await newPerson(browser, 'Bob Builder');
    await share(alice, id, bob, 'editor');

    await bob.page.goto(`/d/${id}`);
    await expect(drawing(bob.page)).toContainText('Launch day');
    await expectSaved(bob.page);

    // Each sees that the other is here.
    await expect(others(alice)).toHaveAccessibleName(
      'Bob Builder is also here',
    );
    await expect(others(bob.page)).toHaveAccessibleName(
      'Alice Owner is also here',
    );

    // Alice types: Bob sees the text and the drawing change as she does.
    await typeAtEnd(alice, '    launch --> party[After party]\n');
    await expect(source(bob.page)).toContainText('After party');
    await expect(drawing(bob.page)).toContainText('After party');
    // …and where she is typing, with her name.
    await expect(caretOf(bob.page, 'Alice Owner')).toBeVisible();

    // Bob types at the same time, somewhere else — key by key, as people
    // do: both end up with the same text.
    await source(bob.page).click();
    await bob.page.keyboard.press('ControlOrMeta+Home');
    await bob.page.keyboard.type('%% reviewed by Bob');
    await bob.page.keyboard.press('Enter');
    await typeAtEnd(alice, '    party --> sleep[Sleep]\n');

    const merged =
      '%% reviewed by Bob\n' +
      PLAN +
      '    launch --> party[After party]\n' +
      '    party --> sleep[Sleep]\n';
    for (const person of [alice, bob.page]) {
      await expect(source(person)).toContainText('%% reviewed by Bob');
      await expect(source(person)).toContainText('party --> sleep[Sleep]');
      await expect(drawing(person)).toContainText('Sleep');
      await expectSaved(person);
    }
    await expect.poll(() => storedCode(alice, id)).toBe(merged);
    await expect(caretOf(alice, 'Bob Builder')).toBeVisible();

    // It is saved for good: a fresh load has all of it…
    await alice.reload();
    await expect(source(alice)).toContainText('reviewed by Bob');
    await expect(drawing(alice)).toContainText('Sleep');

    // …and the history knows who typed.
    await alice.getByRole('button', { name: 'Version history' }).click();
    await expect(
      alice.locator('fg-history-panel').getByRole('listitem').first(),
    ).toContainText('Alice Owner and Bob Builder');

    // The list of who is here names both, and says what they can do.
    await others(alice).click();
    const list = alice.getByRole('group', { name: 'Also in this diagram' });
    await expect(list.getByRole('listitem')).toHaveText([
      /Bob Builder\s*Editing/,
    ]);
    await alice.keyboard.press('Escape');
    await expect(list).toBeHidden();

    // When Bob leaves, he is gone from Alice's screen.
    await bob.context.close();
    await expect(others(alice)).toBeHidden();
  });

  test('each sees where the other is: name on the caret, and on what is selected', async ({
    page: alice,
    browser,
  }) => {
    const id = await aliceWithPlan(alice);
    const bob = await newPerson(browser, 'Bob Builder');
    await share(alice, id, bob, 'editor');
    await bob.page.goto(`/d/${id}`);
    await expect(drawing(bob.page)).toContainText('Launch day');

    // Bob's caret in the code: his name stays on it, not just while typing.
    await typeAtEnd(bob.page, '    launch --> party[After party]');
    const label = alice
      .locator('.cm-ySelectionInfo')
      .filter({ hasText: 'Bob Builder' });
    await expect(label).toBeVisible();
    await alice.waitForTimeout(4500);
    await expect(label).toHaveCSS('opacity', '1');
    await expect(caretOf(alice, 'Bob Builder')).toHaveCSS(
      'border-left-width',
      '2px',
    );

    // Bob selects a box on the canvas: Alice sees it in his colour, named.
    await drawing(bob.page)
      .locator('g.node')
      .filter({ hasText: 'Launch day' })
      .click();
    const theirs = alice
      .locator('fg-visual-layer .remote')
      .filter({ hasText: 'Bob Builder' });
    await expect(theirs).toBeVisible();
    const box = await theirs.boundingBox();
    const node = await drawing(alice)
      .locator('g.node')
      .filter({ hasText: 'Launch day' })
      .boundingBox();
    expect(
      box &&
        node &&
        box.x <= node.x &&
        box.x + box.width >= node.x + node.width,
    ).toBe(true);

    // He clicks away: the outline goes.
    await bob.page.keyboard.press('Escape');
    await expect(theirs).toBeHidden();

    // His mouse: an arrow with his name, where he points on the drawing.
    const idea = await boxOf(
      drawing(bob.page).locator('g.node').filter({ hasText: 'Bright idea' }),
    );
    await bob.page.mouse.move(idea.x + 5, idea.y + 5);
    await bob.page.mouse.move(
      idea.x + idea.width / 2,
      idea.y + idea.height / 2,
      {
        steps: 4,
      },
    );
    const pointer = alice
      .locator('fg-visual-layer .pointer')
      .filter({ hasText: 'Bob Builder' });
    await expect(pointer).toBeVisible();
    const there = await boxOf(
      drawing(alice).locator('g.node').filter({ hasText: 'Bright idea' }),
    );
    await expect
      .poll(async () => {
        const tip = await pointer.boundingBox();
        return (
          !!tip &&
          Math.abs(tip.x - (there.x + there.width / 2)) < 12 &&
          Math.abs(tip.y - (there.y + there.height / 2)) < 12
        );
      })
      .toBe(true);
    // He leaves the drawing: so does his arrow.
    await bob.page.mouse.move(2, 2);
    await expect(pointer).toHaveCount(0);
    await bob.context.close();
  });

  test('a viewer watches the diagram change, and cannot change it', async ({
    page: alice,
    browser,
  }) => {
    const id = await aliceWithPlan(alice);
    const vera = await newPerson(browser, 'Vera Viewer');
    await share(alice, id, vera, 'viewer');

    await vera.page.goto(`/d/${id}`);
    await expect(drawing(vera.page)).toContainText('Launch day');
    await expect(saveStatus(vera.page)).toHaveText('View only');
    await expect(source(vera.page)).toHaveAttribute('contenteditable', 'false');

    await typeAtEnd(alice, '    launch --> party[After party]\n');
    await expect(drawing(vera.page)).toContainText('After party');

    // Alice sees that somebody is watching.
    await others(alice).click();
    await expect(
      alice
        .getByRole('group', { name: 'Also in this diagram' })
        .getByRole('listitem'),
    ).toHaveText([/Vera Viewer\s*Viewing/]);
    await vera.context.close();
  });

  test('a change made by an agent through the API appears while the diagram is open', async ({
    page,
  }) => {
    const id = await aliceWithPlan(page);
    const stored = await (
      await page.request.get(`/api/v1/diagrams/${id}`)
    ).json();

    const byAgent = await page.request.patch(`/api/v1/diagrams/${id}`, {
      headers: { 'X-CSRF-Token': await csrfToken(page) },
      data: {
        code: `${PLAN}    launch --> agent[Added by an agent]\n`,
        version: stored.version,
      },
    });
    expect(byAgent.status()).toBe(200);

    // No reload, no banner, no question: it is simply there.
    await expect(source(page)).toContainText('Added by an agent');
    await expect(drawing(page)).toContainText('Added by an agent');
    await expectSaved(page);
    await expect(page.getByText('changed somewhere else')).toHaveCount(0);

    // And typing carries on from it.
    await typeAtEnd(page, '    agent --> human[Then a human]\n');
    await expect
      .poll(() => storedCode(page, id))
      .toBe(
        `${PLAN}    launch --> agent[Added by an agent]\n    agent --> human[Then a human]\n`,
      );
    await expectSaved(page);
  });

  test('a new title and theme reach everyone who has the diagram open', async ({
    page: alice,
    browser,
  }) => {
    const id = await aliceWithPlan(alice);
    const bob = await newPerson(browser, 'Bob Builder');
    await share(alice, id, bob, 'editor');
    await bob.page.goto(`/d/${id}`);
    await expectSaved(bob.page);

    await alice.getByLabel('Diagram title').fill('Launch plan');
    await alice.getByLabel('Diagram title').press('Enter');
    await expect(bob.page.getByLabel('Diagram title')).toHaveValue(
      'Launch plan',
    );
    await expect(bob.page).toHaveTitle('Launch plan — Freagram');

    await bob.page.getByRole('button', { name: /^Diagram theme:/ }).click();
    await bob.page.getByRole('menuitemradio', { name: 'Forest' }).click();
    await expect(
      alice.getByRole('button', { name: 'Diagram theme: Forest' }),
    ).toBeVisible();
    await bob.context.close();
  });

  test('someone whose access is removed is shown out at once', async ({
    page: alice,
    browser,
  }) => {
    const id = await aliceWithPlan(alice);
    const bob = await newPerson(browser, 'Bob Builder');
    await share(alice, id, bob, 'editor');
    await bob.page.goto(`/d/${id}`);
    await expectSaved(bob.page);
    await expect(others(alice)).toBeVisible();

    const users = await (
      await alice.request.get(`/api/v1/diagrams/${id}/sharing`)
    ).json();
    const removed = await alice.request.delete(
      `/api/v1/diagrams/${id}/collaborators/${users.collaborators[0].userId}`,
      { headers: { 'X-CSRF-Token': await csrfToken(alice) } },
    );
    expect(removed.status()).toBe(204);

    await expect(
      bob.page.getByRole('heading', { name: 'Diagram not found' }),
    ).toBeVisible();
    await expect(bob.page.getByText('Bright idea')).toHaveCount(0);
    await expect(others(alice)).toBeHidden();
    await bob.context.close();
  });

  test('an editor who is made a viewer keeps watching, read-only', async ({
    page: alice,
    browser,
  }) => {
    const id = await aliceWithPlan(alice);
    const bob = await newPerson(browser, 'Bob Builder');
    await share(alice, id, bob, 'editor');
    await bob.page.goto(`/d/${id}`);
    await expectSaved(bob.page);

    await share(alice, id, bob, 'viewer');

    await expect(saveStatus(bob.page)).toHaveText('View only');
    await expect(source(bob.page)).toHaveAttribute('contenteditable', 'false');
    await typeAtEnd(alice, '    launch --> party[After party]\n');
    await expect(drawing(bob.page)).toContainText('After party');
    await bob.context.close();
  });

  test('typing while the connection is down is kept, and sent when it is back', async ({
    page: alice,
    browser,
  }) => {
    // The connection to the live service, with a switch to cut it.
    let down = false;
    const open = new Set<{
      close(options?: { code?: number }): Promise<void>;
    }>();
    await alice.routeWebSocket(/\/ws\/diagrams\//, (socket) => {
      if (down) {
        void socket.close({ code: 1013 });
        return;
      }
      const server = socket.connectToServer();
      open.add(socket);
      open.add(server);
    });

    const id = await aliceWithPlan(alice);
    const bob = await newPerson(browser, 'Bob Builder');
    await share(alice, id, bob, 'editor');
    await bob.page.goto(`/d/${id}`);
    await expectSaved(bob.page);
    await expect(others(bob.page)).toBeVisible();

    down = true;
    for (const socket of open) void socket.close({ code: 1013 });
    await expect(saveStatus(alice)).toHaveText('Offline — reconnecting…');
    // Bob no longer sees her.
    await expect(others(bob.page)).toBeHidden();

    await typeAtEnd(alice, '    launch --> offline[Typed offline]\n');
    await expect(saveStatus(alice)).toHaveText('Offline — not saved yet');
    // She still sees her own work…
    await expect(drawing(alice)).toContainText('Typed offline');
    // …while Bob carries on at his end.
    await source(bob.page).click();
    await bob.page.keyboard.press('ControlOrMeta+Home');
    await bob.page.keyboard.insertText('%% Bob was here\n');
    await expectSaved(bob.page);

    down = false;
    await expectSaved(alice);
    for (const person of [alice, bob.page]) {
      await expect(source(person)).toContainText('Bob was here');
      await expect(drawing(person)).toContainText('Typed offline');
    }
    await expect(others(bob.page)).toHaveAccessibleName(
      'Alice Owner is also here',
    );
    await bob.context.close();
  });
});

test.describe('without the live service', () => {
  test('the editor still works, saving the way it always did', async ({
    page,
  }) => {
    // The live service turns the connection away.
    await page.routeWebSocket(/\/ws\/diagrams\//, (socket) => {
      void socket.close({ code: 4429, reason: 'Too many connections' });
    });
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');
    await expect(
      page.getByText('Live collaboration is not available right now'),
    ).toBeVisible();

    await setSource(page, PLAN);
    await expect(drawing(page)).toContainText('Launch day');
    await expectSaved(page);
    const stored = await (
      await page.request.get(`/api/v1/diagrams/${diagramIdOf(page)}`)
    ).json();
    expect(stored.code).toBe(PLAN);
  });
});
