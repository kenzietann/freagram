import { DIAGRAM_TEMPLATES, supportsLayoutChoice } from '@freagram/shared';
import { expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import { createFromTemplate, drawing, renderSource } from './support/editor';

/**
 * Renders every template with the real Mermaid, under the real Content
 * Security Policy. A template that stops parsing after a Mermaid upgrade — or
 * a diagram type that suddenly needs `unsafe-eval` — fails here.
 */
test('every template renders without errors', async ({ page }) => {
  test.setTimeout(240_000);
  const violations: string[] = [];
  page.on('console', (message) => {
    violations.push(
      ...[message.text()].filter((text) =>
        /Content Security Policy/i.test(text),
      ),
    );
  });

  await signIn(page, newIdentity());
  await createFromTemplate(page, 'Blank diagram');

  const failures: string[] = [];
  for (const template of DIAGRAM_TEMPLATES) {
    const problem = await test.step(template.name, () =>
      renderSource(page, template.code),
    );
    failures.push(
      ...[problem].flatMap((p) => (p ? [`${template.id}: ${p}`] : [])),
    );
  }

  expect(failures, 'templates that failed to render').toEqual([]);
  expect(violations, 'Content Security Policy violations').toEqual([]);
});

test('graph-like diagrams render with both layout engines; the others keep their own', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await signIn(page, newIdentity());
  await createFromTemplate(page, 'Blank diagram');
  const layout = page.getByRole('group', { name: 'Layout engine' });
  const problem = page.locator('.problem');

  const withChoice = DIAGRAM_TEMPLATES.filter((template) =>
    supportsLayoutChoice(template.kind),
  );
  expect(withChoice.map((template) => template.kind).sort()).toEqual([
    'class',
    'er',
    'flowchart',
    'requirement',
    'state',
    'usecase',
  ]);

  for (const template of withChoice) {
    await test.step(template.name, async () => {
      expect(await renderSource(page, template.code)).toBeNull();
      for (const engine of ['Dagre', 'ELK']) {
        const before = await drawing(page).getAttribute('id');
        await layout.getByRole('button', { name: engine }).click();
        await expect(drawing(page)).not.toHaveAttribute('id', before ?? '');
        await expect(problem).toBeHidden();
      }
    });
  }

  // A mindmap radiates from its root: there is no engine to choose, and the
  // diagram renders whatever the stored setting says.
  expect(
    await renderSource(
      page,
      'mindmap\n  root((Topic))\n    One\n    Two\n      Deeper\n',
    ),
  ).toBeNull();
  await expect(layout).toBeHidden();
});
