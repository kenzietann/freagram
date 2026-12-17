import { type Locator, type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  boxOf,
  createFromTemplate,
  csrfToken,
  diagramIdOf,
  drawing,
  expectSaved,
  problem,
  setSource,
  source,
} from './support/editor';
import { newPerson } from './support/people';

const FLOW = [
  'flowchart LR',
  '    %% the way to a release',
  '    plan[Plan] --> build[Build]',
  '    build --> ship[Ship it]',
  '',
].join('\n');

const SEQUENCE = [
  'sequenceDiagram',
  '    participant web as Web app',
  '    participant api as API',
  '    web->>api: Sign in',
  '',
].join('\n');

const ER = [
  'erDiagram',
  '    CUSTOMER ||--o{ ORDER : places',
  '    CUSTOMER {',
  '        string email PK',
  '    }',
  '',
].join('\n');

/** The tools of the visual editor, above the diagram. */
const tools = (page: Page): Locator =>
  page.getByRole('toolbar', { name: 'Edit the diagram' });
const tool = (page: Page, name: string): Locator =>
  tools(page).getByRole('button', { name, exact: true });
/** The field a text is typed into, on the canvas. */
const textField = (page: Page): Locator =>
  page.getByRole('textbox', { name: /^Text of / });
const canvas = (page: Page): Locator =>
  page.getByRole('group', { name: 'Diagram canvas' });
/** A node of a flowchart, by what it says. */
const nodeSaying = (page: Page, text: string): Locator =>
  drawing(page).locator('g.node').filter({ hasText: text });
/** What is marked in the code as "this is what is selected". */
const marked = (page: Page): Locator => page.locator('.cm-fg-selected');
const outlines = (page: Page): Locator =>
  page.locator('fg-visual-layer .outline');
const handles = (page: Page): Locator =>
  page.locator('fg-visual-layer .handle');

/** Types a text into the field on the canvas and confirms it. */
async function typeText(page: Page, text: string): Promise<void> {
  await expect(textField(page)).toBeFocused();
  await textField(page).fill(text);
  await textField(page).press('Enter');
  await expect(textField(page)).toBeHidden();
}

async function centreOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Drags from one point of the page to another, the way a hand does. */
async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

/**
 * A point a few pixels beside the middle of a line of the drawing: where
 * somebody clicks who means the line, and misses it by a little.
 */
function pointBeside(line: Locator, by = 5): Promise<{ x: number; y: number }> {
  return line.evaluate((element, distance) => {
    const path = element as SVGGeometryElement;
    const length = path.getTotalLength();
    const matrix = path.getScreenCTM();
    if (!matrix) throw new Error('the line is not drawn');
    const onScreen = (at: number) => {
      const point = path.getPointAtLength(at);
      return {
        x: matrix.a * point.x + matrix.c * point.y + matrix.e,
        y: matrix.b * point.x + matrix.d * point.y + matrix.f,
      };
    };
    const middle = onScreen(length / 2);
    const ahead = onScreen(length / 2 + 1);
    const along = Math.hypot(ahead.x - middle.x, ahead.y - middle.y) || 1;
    // A step sideways from the direction the line runs in.
    return {
      x: middle.x - ((ahead.y - middle.y) / along) * distance,
      y: middle.y + ((ahead.x - middle.x) / along) * distance,
    };
  }, by);
}

/** A line of a flowchart, by its id. */
const lineOf = (page: Page, id: string): Locator =>
  drawing(page).locator(`path[data-edge="true"][data-id="${id}"]`);

/** Where a line starts or ends, on the screen. */
function endOf(
  page: Page,
  id: string,
  which: 'start' | 'end',
): Promise<{ x: number; y: number }> {
  return lineOf(page, id).evaluate((element, which) => {
    const path = element as SVGGeometryElement;
    const length = path.getTotalLength();
    const p = path.getPointAtLength(which === 'start' ? 0 : length);
    const m = path.getScreenCTM();
    if (!m) throw new Error('the line is not drawn');
    return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f };
  }, which);
}

/**
 * Whether a point is on (or just beside) something drawn. False also while
 * the drawing is being replaced: the question is asked again.
 */
async function isNear(
  point: Promise<{ x: number; y: number }>,
  near: Locator,
  slack = 16,
): Promise<boolean> {
  try {
    const at = await point;
    const box = await near.boundingBox();
    return (
      !!box &&
      at.x >= box.x - slack &&
      at.x <= box.x + box.width + slack &&
      at.y >= box.y - slack &&
      at.y <= box.y + box.height + slack
    );
  } catch {
    return false;
  }
}

test.describe('visual editor', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');
  });

  test('nodes and lines are moved by hand, and the lines stay attached', async ({
    page,
  }) => {
    await setSource(
      page,
      [
        'flowchart TD',
        '    plan[Plan] -->|then| build[Build]',
        '    build --> ship[Ship it]',
        '',
      ].join('\n'),
    );
    await expect(drawing(page)).toContainText('Ship it');
    await expect(tool(page, 'Add node')).toBeEnabled();
    /** That a line ends at a node, once the drawing has settled. */
    const attached = (id: string, which: 'start' | 'end', text: string) =>
      expect
        .poll(() => isNear(endOf(page, id, which), nodeSaying(page, text)))
        .toBe(true);
    const line = (id: string) => lineOf(page, id);

    // A label sits on a chip that is a veil, not a colour of its own: the
    // surface under it still shows through.
    await expect(
      drawing(page).locator('g.edgeLabel p').filter({ hasText: 'then' }),
    ).toHaveCSS('background-color', 'rgba(96, 102, 128, 0.18)');

    // --- drag a node: it goes where it is put, its lines go with it --------
    const before = await centreOf(nodeSaying(page, 'Build'));
    await drag(page, before, { x: before.x + 220, y: before.y + 10 });
    await expect(source(page)).toContainText(
      '%% freagram:layout {"nodes":{"build":[',
    );
    await expect
      .poll(async () => {
        const box = await nodeSaying(page, 'Build').boundingBox();
        return box ? box.x + box.width / 2 : 0;
      })
      .toBeGreaterThan(before.x + 150);
    await attached('L_plan_build_0', 'end', 'Build');
    await attached('L_build_ship_0', 'start', 'Build');
    // Its label stays on its line.
    await expect
      .poll(() =>
        isNear(
          centreOf(
            drawing(page).locator('g.edgeLabel').filter({ hasText: 'then' }),
          ),
          drawing(page).locator('path[data-id="L_plan_build_0"]'),
          4,
        ),
      )
      .toBe(true);
    await expectSaved(page);

    // --- a drag that starts on a line not selected moves the view instead ----
    const unbent = await source(page).textContent();
    const start = await pointBeside(line('L_build_ship_0'), 0);
    await drag(page, start, { x: start.x - 60, y: start.y });
    await expect(source(page)).toHaveText(unbent ?? '');

    // --- drag a selected line: it bends through where it is put --------------
    const middle = await pointBeside(line('L_build_ship_0'), 0);
    await page.mouse.click(middle.x, middle.y);
    await drag(page, middle, { x: middle.x - 120, y: middle.y });
    await expect(source(page)).toContainText('"edges":{"L_build_ship_0":[');
    await attached('L_build_ship_0', 'end', 'Ship it');

    // --- from the keyboard, and back in place --------------------------------
    await nodeSaying(page, 'Build').click();
    await canvas(page).focus();
    const code = await source(page).textContent();
    const was = /"build":\[(-?\d+),(-?\d+)\]/.exec(code ?? '');
    await page.keyboard.press('Shift+ArrowRight');
    await expect(source(page)).toContainText(
      `"build":[${Number(was?.[1]) + 10},${was?.[2]}]`,
    );
    await tool(page, 'Put back in place').click();
    await expect(source(page)).not.toContainText('"build"');
    await expect(source(page)).toContainText('L_build_ship_0');
  });

  test('a flowchart is edited on the canvas, and the code follows', async ({
    page,
  }) => {
    await setSource(page, FLOW);
    await expect(drawing(page)).toContainText('Ship it');
    await expect(tool(page, 'Add node')).toBeEnabled();

    // --- select: the node is outlined, named, and marked in the code -------
    await nodeSaying(page, 'Build').click();
    await expect(tools(page)).toContainText('Node “Build”');
    await expect(outlines(page)).toHaveCount(1);
    await expect(handles(page)).toHaveCount(4);
    await expect(marked(page)).toHaveText('build[Build]');

    // --- rename, in place ---------------------------------------------------
    await nodeSaying(page, 'Build').dblclick();
    await expect(textField(page)).toHaveValue('Build');
    await typeText(page, 'Build & test');
    await expect(source(page)).toContainText('build["Build & test"]');
    await expect(drawing(page)).toContainText('Build & test');
    // The comment and the layout of the source are as they were.
    await expect(source(page)).toContainText('%% the way to a release');
    await expect(source(page)).toContainText('plan[Plan] --> build');

    // --- another shape ------------------------------------------------------
    await tool(page, 'Shape').click();
    await expect(
      page.getByRole('menuitemradio', { name: 'Rectangle' }),
    ).toBeChecked();
    await page.getByRole('menuitemradio', { name: 'Decision' }).click();
    await expect(source(page)).toContainText('build{"Build & test"}');

    // --- a new node, connected from this one ------------------------------
    await tool(page, 'Add a connected node').click();
    await expect(textField(page)).toHaveValue('New node');
    await typeText(page, 'Review');
    await expect(source(page)).toContainText('build --> n1[Review]');
    await expect(nodeSaying(page, 'Review')).toBeVisible();

    // --- connect two nodes by dragging -------------------------------------
    await expect(tools(page)).toContainText('Node “Review”');
    await expect(handles(page)).toHaveCount(4);
    await drag(
      page,
      await centreOf(handles(page).first()),
      await centreOf(nodeSaying(page, 'Ship it')),
    );
    await expect(source(page)).toContainText('n1 --> ship');
    await expect(tools(page)).toContainText('Edge from “Review” to “Ship it”');

    // --- a label for the new edge -------------------------------------------
    await canvas(page).press('Enter');
    await typeText(page, 'approved');
    await expect(source(page)).toContainText('n1 -->|approved| ship');
    await expect(drawing(page)).toContainText('approved');

    // --- an edge is hit by clicking near it, not only exactly on it -----
    const firstEdge = drawing(page).locator(
      'path[data-edge="true"][data-id="L_plan_build_0"]',
    );
    const beside = await pointBeside(firstEdge);
    await page.mouse.click(beside.x, beside.y);
    await expect(tools(page)).toContainText(
      'Edge from “Plan” to “Build & test”',
    );
    await expect(marked(page)).toHaveText('-->');
    await tool(page, 'Line style').click();
    await page.getByRole('menuitemradio', { name: 'Dotted arrow' }).click();
    await expect(source(page)).toContainText('plan[Plan] -.-> build');

    // --- group, and take the group apart again -----------------------------
    await nodeSaying(page, 'Plan').click();
    await nodeSaying(page, 'Build & test').click({ modifiers: ['Shift'] });
    await expect(tools(page)).toContainText('2 selected');
    await tool(page, 'Group').click();
    await typeText(page, 'Preparation');
    await expect(source(page)).toContainText('subgraph group1 [Preparation]');
    await expect(drawing(page).locator('g.cluster')).toContainText(
      'Preparation',
    );
    await expect(tools(page)).toContainText('Group “Preparation”');
    await tool(page, 'Ungroup').click();
    await expect(source(page)).not.toContainText('subgraph');
    await expect(drawing(page).locator('g.cluster')).toHaveCount(0);
    await expect(tools(page)).toContainText('2 selected');

    // --- delete, and take that back -----------------------------------------
    await nodeSaying(page, 'Review').click();
    await canvas(page).press('Delete');
    await expect(nodeSaying(page, 'Review')).toHaveCount(0);
    await expect(source(page)).not.toContainText('n1');
    await expect(source(page)).not.toContainText('approved');

    await canvas(page).press('ControlOrMeta+z');
    await expect(nodeSaying(page, 'Review')).toBeVisible();
    await expect(source(page)).toContainText('n1 -->|approved| ship');

    // --- all of it is saved like anything typed ----------------------------
    await expectSaved(page);
    await page.reload();
    await expect(source(page)).toContainText('build{"Build & test"}');
    await expect(source(page)).toContainText('n1 -->|approved| ship');
    await expect(nodeSaying(page, 'Review')).toBeVisible();
    await expect(problem(page)).toBeHidden();
  });

  test('everything can be done from the keyboard', async ({ page }) => {
    await setSource(page, FLOW);
    await expect(drawing(page)).toContainText('Ship it');

    // Pick a node from the list of what there is.
    await tool(page, 'Select').focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('menuitem', { name: 'Node “Plan”' }),
    ).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(tools(page)).toContainText('Node “Build”');
    await expect(tool(page, 'Select')).toBeFocused();

    // F2 renames, from a tool as from the canvas.
    await page.keyboard.press('F2');
    await expect(textField(page)).toBeFocused();
    await page.keyboard.type('Assemble');
    await page.keyboard.press('Enter');
    await expect(source(page)).toContainText('build[Assemble]');
    await expect(canvas(page)).toBeFocused();

    // Connect it to another node chosen from a list.
    await tool(page, 'Connect to').focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('menuitem', { name: 'Node “Plan”' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(source(page)).toContainText('build --> plan');
    await expect(tools(page)).toContainText('Edge from “Assemble” to “Plan”');
    // The tool is gone with the node's selection; the keyboard is not lost.
    await expect(canvas(page)).toBeFocused();

    await page.keyboard.press('Delete');
    await expect(source(page)).not.toContainText('build --> plan');
    await expect(page.getByText('Deleted', { exact: true })).toBeAttached();

    // Escape lets go of the selection.
    await tool(page, 'Select').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(tools(page)).toContainText('Node “Plan”');
    await canvas(page).focus();
    await page.keyboard.press('Escape');
    await expect(tool(page, 'Delete')).toHaveCount(0);
  });

  test('the caret in the code points at the element on the canvas', async ({
    page,
  }) => {
    await setSource(page, FLOW);
    await expect(drawing(page)).toContainText('Ship it');
    await page.locator('.cm-line').filter({ hasText: 'ship[Ship it]' }).click();
    await expect(
      page.locator(
        'fg-visual-layer .outline.is-hint, fg-visual-layer .stroke.is-hint',
      ),
    ).toHaveCount(1);
    // Pointed at, not selected: there are no tools for it yet.
    await expect(tool(page, 'Delete')).toHaveCount(0);
  });

  test('a sequence diagram is edited on the canvas', async ({ page }) => {
    await setSource(page, SEQUENCE);
    await expect(drawing(page)).toContainText('Sign in');
    await expect(tool(page, 'Add participant')).toBeEnabled();

    // --- a new participant ---------------------------------------------------
    await tool(page, 'Add participant').click();
    await expect(textField(page)).toHaveValue('New participant');
    await typeText(page, 'Database');
    await expect(source(page)).toContainText('participant Database');
    await expect(tools(page)).toContainText('Participant “Database”');

    // --- a message, by dragging from one participant to the next -----------
    const api = drawing(page)
      .locator('[data-et="participant"][data-id="api"]')
      .first();
    await api.click();
    await expect(tools(page)).toContainText('Participant “API”');
    await expect(handles(page)).toHaveCount(4);
    // Dropped next to the lifeline of the other, where there is room.
    const lifeline = await boxOf(
      drawing(page).locator('[data-et="life-line"][data-id="Database"]'),
    );
    await drag(page, await centreOf(handles(page).nth(1)), {
      x: lifeline.x + lifeline.width / 2 + 4,
      y: lifeline.y + lifeline.height * 0.6,
    });
    await expect(textField(page)).toHaveValue('Message');
    await typeText(page, 'Look up; fast');
    // (A semicolon would end the statement: it is written as its code.)
    await expect(source(page)).toContainText(
      'api->>Database: Look up#59; fast',
    );
    await expect(drawing(page)).toContainText('Look up; fast');

    // --- another kind of arrow ----------------------------------------------
    await expect(tools(page)).toContainText('Message “Look up; fast”');
    await tool(page, 'Line style').click();
    await page
      .getByRole('menuitemradio', { name: 'Dashed arrow (reply)' })
      .click();
    await expect(source(page)).toContainText('api-->>Database: Look up');

    // --- rename a participant: its alias, not its id ------------------------
    await drawing(page)
      .locator('[data-et="participant"][data-id="web"]')
      .first()
      .dblclick();
    await typeText(page, 'Browser');
    await expect(source(page)).toContainText('participant web as Browser');
    await expect(source(page)).toContainText('web->>api: Sign in');

    // --- make one a person ------------------------------------------------------
    await tool(page, 'Drawn as').click();
    await page.getByRole('menuitemradio', { name: 'Person' }).click();
    await expect(source(page)).toContainText('actor web as Browser');

    // --- delete a message by its words ---------------------------------------
    await drawing(page)
      .locator('text.messageText', { hasText: 'Sign in' })
      .click();
    await expect(tools(page)).toContainText('Message “Sign in”');
    await expect(marked(page)).toHaveText('web->>api: Sign in');
    await canvas(page).press('Backspace');
    await expect(source(page)).not.toContainText('Sign in');
    await expect(drawing(page)).not.toContainText('Sign in');

    await expectSaved(page);
    await expect(problem(page)).toBeHidden();
  });

  test('an ER diagram is edited on the canvas', async ({ page }) => {
    await setSource(page, ER);
    await expect(drawing(page)).toContainText('places');
    await expect(tool(page, 'Add entity')).toBeEnabled();

    // --- rename an entity: a text that cannot be its name becomes an alias --
    const entity = (name: string) =>
      drawing(page).locator(`g.node[id*="-entity-${name}-"]`);
    const first = await centreOf(entity('ORDER'));
    await page.mouse.dblclick(first.x, first.y);
    await typeText(page, 'Order (50% paid)');
    await expect(source(page)).toContainText('ORDER["Order (50#37; paid)"]');
    await expect(drawing(page)).toContainText('Order (50% paid)');

    // --- how many, at the end of a relationship, and its line -------------
    const places = await centreOf(
      drawing(page).locator('g.edgeLabel').filter({ hasText: 'places' }),
    );
    await page.mouse.click(places.x, places.y);
    await expect(tools(page)).toContainText(
      'Relationship “places” between “CUSTOMER” and “Order (50% paid)”',
    );
    await tool(page, 'At the end').click();
    await page.getByRole('menuitemradio', { name: 'One or more' }).click();
    await expect(source(page)).toContainText('CUSTOMER ||--|{ ORDER : places');
    await tool(page, 'Line').click();
    await page
      .getByRole('menuitemradio', { name: 'Dashed line (non-identifying)' })
      .click();
    await expect(source(page)).toContainText('CUSTOMER ||..|{ ORDER : places');

    // --- attributes: a new one, typed over; another one rewritten --------
    const orderAgain = await centreOf(entity('ORDER'));
    await page.mouse.click(orderAgain.x, orderAgain.y);
    await tool(page, 'Add attribute').click();
    await expect(textField(page)).toHaveValue('string name');
    await typeText(page, 'date placed');
    await expect(source(page)).toContainText('date placed');
    await expect(drawing(page)).toContainText('placed');

    const email = await centreOf(
      entity('CUSTOMER').locator('g.row-rect-odd, g.row-rect-even').first(),
    );
    await page.mouse.dblclick(email.x, email.y);
    await expect(textField(page)).toHaveValue('string email PK');
    await typeText(page, 'varchar(255) email pk, uk "sign-in"');
    await expect(source(page)).toContainText(
      'varchar(255) email PK, UK "sign-in"',
    );
    await expect(drawing(page)).toContainText('sign-in');

    // --- a related entity, named as it is typed ------------------------------
    const order = await centreOf(entity('ORDER'));
    await page.mouse.click(order.x, order.y);
    await tool(page, 'Add a related entity').click();
    await expect(textField(page)).toHaveValue('New entity');
    await typeText(page, 'Invoice');
    await expect(source(page)).toContainText(
      'ORDER ||--o{ Invoice : "relates to"',
    );
    await expect(drawing(page)).toContainText('Invoice');

    // --- delete an entity, with its relationships ------------------------
    const customer = await centreOf(entity('CUSTOMER'));
    await page.mouse.click(customer.x, customer.y);
    await expect(tools(page)).toContainText('Entity “CUSTOMER”');
    await canvas(page).press('Backspace');
    await expect(source(page)).not.toContainText('CUSTOMER');
    await expect(source(page)).toContainText('ORDER ||--o{ Invoice');

    await expectSaved(page);
    await expect(problem(page)).toBeHidden();
  });

  test('leaves alone what it cannot edit: other diagrams, and syntax it does not know', async ({
    page,
  }) => {
    // A kind of diagram without visual editing (yet): no tools, no fuss.
    await setSource(page, 'classDiagram\n    class Animal\n');
    await expect(drawing(page)).toContainText('Animal');
    await expect(tools(page)).toBeHidden();
    await expect(page.getByText('can only be edited as code')).toBeHidden();

    // A sequence diagram with something in it this editor has not learnt:
    // it says so rather than guess.
    await setSource(page, `${SEQUENCE}    web->>()api: Halfway there\n`);
    await expect(drawing(page)).toContainText('Halfway there');
    await expect(problem(page)).toBeHidden();
    await expect(page.getByText('can only be edited as code')).toBeVisible();
    await expect(tools(page)).toBeHidden();

    // While the source has an error, the tools wait.
    await setSource(page, FLOW);
    await expect(tool(page, 'Add node')).toBeEnabled();
    await source(page).press('ControlOrMeta+End');
    await page.keyboard.insertText('    ship -> -> nowhere');
    await expect(problem(page)).toBeVisible();
    await expect(tool(page, 'Add node')).toBeDisabled();
  });

  test('a viewer gets nothing to edit with; an editor sees at once what is done on the canvas', async ({
    page,
    browser,
  }) => {
    await setSource(page, FLOW);
    await expect(drawing(page)).toContainText('Ship it');
    await expectSaved(page);
    const id = diagramIdOf(page);
    const viewer = await newPerson(browser, 'Vera Viewer');
    const editor = await newPerson(browser, 'Eddie Editor');
    for (const [person, role] of [
      [viewer, 'viewer'],
      [editor, 'editor'],
    ] as const) {
      const response = await page.request.post(
        `/api/v1/diagrams/${id}/collaborators`,
        {
          headers: { 'X-CSRF-Token': await csrfToken(page) },
          data: { email: person.identity.email, role },
        },
      );
      expect(response.status()).toBe(201);
    }

    await viewer.page.goto(`/d/${id}`);
    await editor.page.goto(`/d/${id}`);
    await expect(drawing(viewer.page)).toContainText('Ship it');
    await expect(tool(editor.page, 'Add node')).toBeEnabled();

    // The viewer: no tools, and a click selects nothing.
    await expect(tools(viewer.page)).toBeHidden();
    await nodeSaying(viewer.page, 'Plan').click();
    await expect(outlines(viewer.page)).toHaveCount(0);

    // The owner renames a node on the canvas…
    await nodeSaying(page, 'Plan').dblclick();
    await typeText(page, 'Think');
    await expect(nodeSaying(editor.page, 'Think')).toBeVisible();
    await expect(nodeSaying(viewer.page, 'Think')).toBeVisible();

    // …and the editor deletes another one, there too.
    await nodeSaying(editor.page, 'Ship it').click();
    await canvas(editor.page).press('Delete');
    await expect(nodeSaying(page, 'Ship it')).toHaveCount(0);
    await expect(source(page)).toContainText('plan[Think] --> build[Build]');
    await expect(source(page)).not.toContainText('ship');

    await viewer.context.close();
    await editor.context.close();
  });
});
