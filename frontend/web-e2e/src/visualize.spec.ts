import { type Page, expect, test } from '@playwright/test';
import {
  type AnthropicCall,
  TEST_AI_KEY,
  aDiagramAnswer,
  giveKey,
  stubAnthropic,
  watchForLeaks,
} from './support/anthropic';
import { newIdentity, signIn } from './support/auth';
import { drawing, source } from './support/editor';

const TEXT = [
  'Release process. Every change is planned first.',
  'Then it is built and reviewed. If the review fails, it goes back to building.',
  'Once it passes, it ships.',
].join('\n');

const FLOW = [
  'flowchart LR',
  '    plan[Plan] --> build[Build]',
  '    build --> review{Reviewed?}',
  '    review -- No --> build',
  '    review -- Yes --> ship[Ship]',
  '',
].join('\n');

const MIND = [
  'mindmap',
  '  root((Release process))',
  '    Plan',
  '    Build',
  '    Review',
  '    Ship',
  '',
].join('\n');

const TIMELINE = [
  'timeline',
  '    title Release process',
  '    Plan : Every change is planned',
  '    Build : Built and reviewed',
  '    Ship : Once it passes',
  '',
].join('\n');

/** What the page told Claude. */
const said = (call: AnthropicCall): string =>
  call.body?.messages?.[0]?.content ?? '';

async function openFromText(page: Page) {
  await page.getByRole('button', { name: 'New diagram' }).first().click();
  await page
    .getByRole('dialog', { name: 'New diagram' })
    .getByRole('button', { name: /From your text/ })
    .click();
  return page.getByRole('dialog', { name: 'Diagram from your text' });
}

test.describe('Diagram from your text (bring your own key)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
  });

  test('draws pasted text several ways, and the one picked becomes the diagram', async ({
    page,
  }) => {
    const leaks = watchForLeaks(page, TEST_AI_KEY);
    const calls = await stubAnthropic(page, (call) => {
      const message = said(call);
      if (message.includes('into a flowchart')) {
        return { text: aDiagramAnswer(FLOW, 'The steps as a flowchart.') };
      }
      if (message.includes('into a mindmap')) {
        return { text: aDiagramAnswer(MIND) };
      }
      if (message.includes('into a timeline')) {
        return { text: aDiagramAnswer(TIMELINE) };
      }
      return { text: 'Another kind of diagram would add nothing here.' };
    });
    await giveKey(page);

    const dialog = await openFromText(page);
    await dialog.getByRole('textbox', { name: 'Your text' }).fill(TEXT);
    await dialog.getByRole('button', { name: 'Draw it' }).click();

    await expect(dialog.locator('.candidate__pick')).toHaveCount(3);
    await expect(dialog).toContainText(
      'Another kind of diagram would add nothing here.',
    );
    // Four questions, each with the text, straight to Anthropic.
    const asked = calls.filter((call) => call.method === 'POST');
    expect(asked).toHaveLength(4);
    for (const call of asked) expect(said(call)).toContain(TEXT);

    await dialog.getByRole('button', { name: 'Use the Mind map' }).click();
    await expect(page).toHaveURL(/\/d\//);
    await expect(drawing(page)).toContainText('Review');
    await expect(source(page)).toContainText('root((Release process))');
    await expect(page.getByLabel('Diagram title')).toHaveValue(
      'Release process',
    );
    expect(leaks).toEqual([]);
  });

  test('without a key, it says where to add one', async ({ page }) => {
    const calls = await stubAnthropic(page, () => ({ text: 'unused' }));
    const dialog = await openFromText(page);
    await dialog.getByRole('textbox', { name: 'Your text' }).fill(TEXT);
    await dialog.getByRole('button', { name: 'Draw it' }).click();
    await expect(dialog.getByRole('alert')).toContainText(
      'Add your Anthropic API key in Settings',
    );
    await dialog.getByRole('link', { name: 'Add a key in Settings' }).click();
    await expect(page).toHaveURL(/\/settings\/ai$/);
    expect(calls).toHaveLength(0);
  });
});
