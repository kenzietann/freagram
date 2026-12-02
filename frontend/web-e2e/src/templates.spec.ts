import {
  DEFAULT_DIAGRAM_CODE,
  DEFAULT_DIAGRAM_PHRASES,
  DIAGRAM_TEMPLATES,
  localizeCode,
  localizeTemplate,
  supportsLayoutChoice,
} from '@freagram/shared';
// The translations themselves, to render every template as each language
// writes it. (A test reaching into the app's files, not a dependency.)
// eslint-disable-next-line @nx/enforce-module-boundaries
import { es } from '../../web/src/app/core/i18n/locales/es';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { ja } from '../../web/src/app/core/i18n/locales/ja';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { ko } from '../../web/src/app/core/i18n/locales/ko';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { zh } from '../../web/src/app/core/i18n/locales/zh';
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

/** Every English text, in a language where it has one. */
const translator =
  (messages: Readonly<Record<string, string>>) =>
  (text: string): string =>
    messages[text] ?? text;

/**
 * A diagram started in another language has its labels in that language:
 * every template still renders once its texts are translated.
 */
test('every template renders in every language', async ({ page }) => {
  test.setTimeout(480_000);
  await signIn(page, newIdentity());
  await createFromTemplate(page, 'Blank diagram');

  const failures: string[] = [];
  for (const [language, messages] of Object.entries({ ja, zh, ko, es })) {
    const translate = translator(messages);
    const sources = [
      {
        id: 'blank',
        code: localizeCode(
          DEFAULT_DIAGRAM_CODE,
          DEFAULT_DIAGRAM_PHRASES,
          translate,
        ),
      },
      ...DIAGRAM_TEMPLATES.filter((template) => !!template.phrases).map(
        (template) => ({
          id: template.id,
          code: localizeTemplate(template, translate).code,
        }),
      ),
    ];
    for (const { id, code } of sources) {
      const problem = await test.step(`${language} ${id}`, () =>
        renderSource(page, code));
      failures.push(
        ...[problem].flatMap((p) => (p ? [`${language} ${id}: ${p}`] : [])),
      );
    }
  }
  expect(failures, 'translated templates that failed to render').toEqual([]);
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
