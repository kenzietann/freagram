import { AxeBuilder } from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  createFromTemplate,
  csrfToken,
  diagramIdOf,
  drawing,
  problem,
  setSource,
  source,
} from './support/editor';
import { newVisitor } from './support/people';

/**
 * An automated accessibility check (axe-core, WCAG 2.1 A and AA) of every
 * page and dialog, in the light and in the dark theme.
 *
 * It finds what a machine can find: missing names, roles used wrongly,
 * contrast, ids used twice. That keyboard and screen reader use actually
 * work is tested where each feature is tested.
 */

/** The drawing itself is Mermaid's, in colours the diagram's theme chose. */
const DRAWING = 'fg-diagram-canvas .surface';
const HOME_DRAWING = 'fg-home-page .canvas__drawing';

async function expectAccessible(page: Page, what: string): Promise<void> {
  // A dialog that is still fading in has no colours to measure yet. (What
  // never ends, like a blinking caret, is not waited for.)
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude(DRAWING)
    .exclude(HOME_DRAWING)
    .analyze();
  const found = violations.flatMap((violation) =>
    violation.nodes.map(
      (node) =>
        `${violation.id} (${violation.impact}): ${node.target.join(' ')} — ${
          node.failureSummary?.split('\n')[1]?.trim() ?? violation.help
        }`,
    ),
  );
  expect(found, `accessibility problems on ${what}`).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`accessibility (${theme} theme)`, () => {
    test.beforeEach(async ({ page }) => {
      // The theme somebody chose, as the app keeps it.
      await page.addInitScript((chosen) => {
        localStorage.setItem('freagram.theme', chosen);
      }, theme);
    });

    test('the homepage', async ({ page }) => {
      await page.goto('/');
      await expect(
        page.getByRole('img', { name: /The diagram the code draws/ }),
      ).toBeVisible();
      await expectAccessible(page, 'the homepage');
    });

    test('the sign-in page', async ({ page }) => {
      await page.goto('/login');
      await expect(
        page.getByRole('link', { name: 'Continue with Google' }),
      ).toBeVisible();
      await expectAccessible(page, 'the sign-in page');
    });

    test('the dashboard, its gallery and the command palette', async ({
      page,
    }) => {
      await signIn(page, newIdentity());
      await expectAccessible(page, 'the empty dashboard');

      await page.getByRole('button', { name: 'New diagram' }).first().click();
      await expect(
        page.getByRole('dialog', { name: 'New diagram' }),
      ).toBeVisible();
      await expectAccessible(page, 'the template gallery');
      await page
        .getByRole('dialog', { name: 'New diagram' })
        .getByRole('button', { name: /^Flowchart/ })
        .click();
      await expect(drawing(page)).toBeVisible();

      await page.getByRole('link', { name: 'Back to all diagrams' }).click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'All diagrams' }),
      ).toBeVisible();
      await expectAccessible(page, 'the dashboard with a diagram');

      await page.getByRole('button', { name: 'Commands' }).click();
      await expect(
        page.getByRole('dialog', { name: 'Command palette' }),
      ).toBeVisible();
      await expectAccessible(page, 'the command palette');
    });

    test('the editor, with everything it can show', async ({ page }) => {
      await signIn(page, newIdentity());
      await createFromTemplate(page, 'Flowchart');
      await expectAccessible(page, 'the editor');

      // Something selected on the canvas: the tools for it, the handles.
      await drawing(page).locator('g.node').first().click();
      await expect(
        page.getByRole('toolbar', { name: 'Edit the diagram' }),
      ).toContainText('Node');
      await expectAccessible(page, 'the editor with a node selected');

      // The assistant's box in use (no key yet: it says so).
      await page
        .getByRole('textbox', { name: 'Describe a diagram or a change' })
        .click();
      await expectAccessible(page, 'the editor with the assistant in use');

      // A syntax error, and what is said about it.
      await source(page).press('ControlOrMeta+End');
      await page.keyboard.insertText('    broken -> -> line');
      await expect(problem(page)).toBeVisible();
      await expectAccessible(page, 'the editor with a syntax error');
      await setSource(page, 'flowchart TD\n    a[Fine] --> b[Again]\n');
      await expect(problem(page)).toBeHidden();

      await page
        .getByRole('button', { name: 'Version history', exact: true })
        .click();
      await expect(page.getByText('Version history').last()).toBeVisible();
      await expectAccessible(page, 'the editor with the history open');
      await page
        .getByRole('button', { name: 'Version history', exact: true })
        .click();

      await page.getByRole('button', { name: 'Share', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, 'the share dialog');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Export' }).click();
      await page.getByRole('menuitem', { name: /PNG/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, 'the export dialog');
    });

    test('the settings pages and the agent page', async ({ page }) => {
      await signIn(page, newIdentity());
      for (const [path, heading] of [
        ['/settings/profile', 'Profile'],
        ['/settings/appearance', 'Appearance'],
        ['/settings/accounts', 'Connected accounts'],
        ['/settings/api-keys', 'API keys'],
        ['/settings/ai', 'AI assistant'],
        ['/settings/danger', 'Delete account'],
      ] as const) {
        await page.goto(path);
        await expect(
          page.getByRole('heading', { level: 2, name: heading }),
        ).toBeVisible();
        await expectAccessible(page, `settings: ${heading}`);
      }
      await page.goto('/connect');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page, 'the "Connect an agent" page');
    });

    test('a shared diagram, and a page that is not there', async ({
      page,
      browser,
    }) => {
      await signIn(page, newIdentity());
      await createFromTemplate(page, 'Sequence diagram');
      const response = await page.request.post(
        `/api/v1/diagrams/${diagramIdOf(page)}/share-links`,
        {
          headers: { 'X-CSRF-Token': await csrfToken(page) },
          data: { role: 'viewer' },
        },
      );
      const { token } = (await response.json()) as { token: string };

      const visitor = await newVisitor(browser);
      await visitor.page.addInitScript((chosen) => {
        localStorage.setItem('freagram.theme', chosen);
      }, theme);
      await visitor.page.goto(`/s/${token}`);
      await expect(drawing(visitor.page)).toBeVisible();
      await expectAccessible(
        visitor.page,
        'the public page of a shared diagram',
      );

      await visitor.page.goto('/no/such/page');
      await expect(
        visitor.page.getByRole('heading', { level: 1 }),
      ).toBeVisible();
      await expectAccessible(visitor.page, 'the "not found" page');
      await visitor.context.close();
    });
  });
}
