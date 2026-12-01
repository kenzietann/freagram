import { type Locator, type Page, expect, test } from '@playwright/test';
import {
  type AnthropicCall,
  TEST_AI_KEY,
  aDiagramAnswer,
  giveKey,
  stubAnthropic,
  watchForLeaks,
} from './support/anthropic';
import { newIdentity, signIn } from './support/auth';
import {
  createFromTemplate,
  drawing,
  expectSaved,
  problem,
  setSource,
  source,
} from './support/editor';

const FLOW = [
  'flowchart LR',
  '    %% the way to a release',
  '    plan[Plan] --> build[Build]',
  '    build --> ship[Ship it]',
  '',
].join('\n');

const WITH_REVIEW = [
  'flowchart LR',
  '    %% the way to a release',
  '    plan[Plan] --> build[Build]',
  '    build --> review{Reviewed?}',
  '    review -- Yes --> ship[Ship it]',
  '    review -- No --> build',
  '',
].join('\n');

/** The assistant's prompt box, on the canvas. */
const assistant = (page: Page): Locator =>
  page.getByRole('region', { name: 'Diagram assistant' });
const promptBox = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Describe a diagram or a change' });
/** The review of what it proposes. */
const review = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Review the proposed change' });
/** Lines of the diff, by what happens to them. */
const diffLines = (page: Page, type: 'added' | 'removed'): Locator =>
  review(page).locator(`.row[data-type="${type}"] .text`);

async function ask(page: Page, request: string): Promise<void> {
  await promptBox(page).fill(request);
  await promptBox(page).press('Enter');
}

/** What the page told Claude: the one message of a request. */
const said = (call: AnthropicCall): string =>
  call.body?.messages?.[0]?.content ?? '';

test.describe('AI assistant (bring your own key)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
  });

  test('the key is kept in the browser, checked with Anthropic, and never reaches Freagram', async ({
    page,
  }) => {
    const leaks = watchForLeaks(page, TEST_AI_KEY);
    const calls = await stubAnthropic(page, () => ({
      model: 'claude-sonnet-5-5',
      name: 'Claude Sonnet 5.5',
    }));

    await page.goto('/settings/ai');
    await expect(
      page.getByRole('heading', { level: 2, name: 'AI assistant' }),
    ).toBeVisible();
    await expect(page.getByText('A key is saved in this browser')).toBeHidden();

    // The field hides what is typed, like a password.
    const field = page.getByLabel('API key', { exact: true });
    await expect(field).toHaveAttribute('type', 'password');
    await field.fill(TEST_AI_KEY);
    await page.getByRole('button', { name: 'Save key' }).click();

    // Saved here…
    await expect(
      page.getByText('A key is saved in this browser'),
    ).toBeVisible();
    await expect(page.locator('.saved code')).toHaveText('sk-ant-…E2EK');
    // (The field is for a replacement now, and says so; it is empty again.)
    await expect(page.getByLabel('Replace it with another key')).toHaveValue(
      '',
    );
    await expect(page.locator('body')).not.toContainText(TEST_AI_KEY);
    const stored = await page.evaluate(() =>
      Object.entries(localStorage).filter(([name]) =>
        name.startsWith('freagram.ai.key.'),
      ),
    );
    expect(stored).toHaveLength(1);
    expect(stored[0][1]).toBe(TEST_AI_KEY);
    expect(await page.evaluate(() => document.cookie)).not.toContain(
      TEST_AI_KEY,
    );

    // …and checked with Anthropic, directly, at no cost.
    await expect(
      page.getByText('The key works, and can use Claude Sonnet 5.5.'),
    ).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('GET');
    expect(calls[0].path).toBe('/v1/models/claude-sonnet-5-5');
    expect(calls[0].headers['authorization']).toBe(`Bearer ${TEST_AI_KEY}`);
    expect(calls[0].headers['anthropic-dangerous-direct-browser-access']).toBe(
      'true',
    );

    // It is still there after a reload, and after signing out and in again
    // nothing of it has gone to the server in the meantime.
    await page.reload();
    await expect(page.locator('.saved code')).toHaveText('sk-ant-…E2EK');

    // The model can be changed; that too stays in the browser.
    await page.getByRole('radio', { name: /Claude Haiku 5\.5/ }).check();
    expect(
      await page.evaluate(() => localStorage.getItem('freagram.ai.model')),
    ).toBe('claude-haiku-5-5');

    await page.getByRole('button', { name: 'Remove key' }).click();
    await expect(page.getByText('A key is saved in this browser')).toBeHidden();
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).filter((name) =>
          name.startsWith('freagram.ai.key.'),
        ),
      ),
    ).toEqual([]);

    // Not in an address, not in a header, not in a body: Freagram's server
    // has not seen the key.
    expect(leaks).toEqual([]);
  });

  test('a change is proposed as a diff, and applied only when accepted', async ({
    page,
  }) => {
    const leaks = watchForLeaks(page, TEST_AI_KEY);
    const calls = await stubAnthropic(page, () => ({
      text: aDiagramAnswer(
        WITH_REVIEW,
        'I added a review step before shipping.',
      ),
      inputTokens: 1204,
      outputTokens: 310,
    }));
    await giveKey(page);
    await createFromTemplate(page, 'Flowchart');
    await setSource(page, FLOW);
    await expect(drawing(page)).toContainText('Ship it');
    await expectSaved(page);

    await expect(promptBox(page)).toHaveAttribute(
      'placeholder',
      'Describe a diagram or a change…',
    );
    await ask(page, 'Add a review step before shipping');

    // --- what was sent, and where ----------------------------------------
    await expect(review(page)).toBeVisible();
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call.method).toBe('POST');
    expect(call.path).toBe('/v1/messages');
    expect(call.headers['authorization']).toBe(`Bearer ${TEST_AI_KEY}`);
    expect(call.headers['anthropic-dangerous-direct-browser-access']).toBe(
      'true',
    );
    expect(call.body?.model).toBe('claude-sonnet-5-5');
    expect(call.body?.stream).toBe(true);
    expect(call.body?.system).toContain('Mermaid');
    expect(said(call)).toContain(
      '<request>\nAdd a review step before shipping\n</request>',
    );
    expect(said(call)).toContain('plan[Plan] --> build[Build]');
    expect(said(call)).toContain('%% the way to a release');

    // --- the proposal: said, shown as a diff, and drawn ------------------
    await expect(review(page)).toContainText(
      'I added a review step before shipping.',
    );
    await expect(diffLines(page, 'removed')).toHaveText([
      '    build --> ship[Ship it]',
    ]);
    await expect(diffLines(page, 'added')).toHaveText([
      '    build --> review{Reviewed?}',
      '    review -- Yes --> ship[Ship it]',
      '    review -- No --> build',
    ]);
    await expect(
      review(page).getByRole('img', { name: 'The diagram as proposed' }),
    ).toContainText('Reviewed?');
    await expect(review(page)).toContainText(
      'Written by Claude Sonnet 5.5 with your key: 1,204 tokens in, 310 out.',
    );
    // Nothing has changed yet. (The page behind an open dialog is not
    // there for assistive technology, so it is looked at as markup.)
    await expect(page.locator('fg-code-editor .cm-content')).not.toContainText(
      'Reviewed?',
    );
    await expect(drawing(page)).not.toContainText('Reviewed?');

    // --- rejected: as if nothing had been asked ---------------------------
    await review(page).getByRole('button', { name: 'Reject' }).click();
    await expect(review(page)).toBeHidden();
    await expect(source(page)).not.toContainText('Reviewed?');
    await expect(promptBox(page)).toHaveValue(
      'Add a review step before shipping',
    );

    // --- asked again, and accepted -----------------------------------------
    await promptBox(page).press('Enter');
    await expect(review(page)).toBeVisible();
    await review(page).getByRole('button', { name: 'Accept' }).click();
    await expect(review(page)).toBeHidden();
    await expect(source(page)).toContainText('build --> review{Reviewed?}');
    await expect(source(page)).toContainText('%% the way to a release');
    await expect(drawing(page)).toContainText('Reviewed?');
    await expect(promptBox(page)).toHaveValue('');
    await expectSaved(page);

    // One step to undo, like any other edit.
    await source(page).press('ControlOrMeta+z');
    await expect(source(page)).not.toContainText('Reviewed?');
    await expect(drawing(page)).not.toContainText('Reviewed?');

    expect(leaks).toEqual([]);
  });

  test('a new diagram is written from a description', async ({ page }) => {
    const calls = await stubAnthropic(page, () => ({
      text: aDiagramAnswer(
        'sequenceDiagram\n    participant U as User\n    participant A as API\n    U->>A: Sign in\n    A-->>U: Session cookie',
        'Here is the sign-in as a sequence diagram.',
      ),
    }));
    await giveKey(page);
    await createFromTemplate(page, 'Blank diagram');

    await ask(page, 'A user signing in to an API');
    await expect(review(page)).toBeVisible();
    await expect(
      review(page).getByRole('img', { name: 'The diagram as proposed' }),
    ).toContainText('Session cookie');
    await review(page).getByRole('button', { name: 'Accept' }).click();

    await expect(source(page)).toContainText('U->>A: Sign in');
    await expect(drawing(page)).toContainText('Session cookie');
    await expect(problem(page)).toBeHidden();
    expect(said(calls[0])).toContain('<request>\nA user signing in to an API');
  });

  test('a syntax error is fixed on request, from where the error is shown', async ({
    page,
  }) => {
    const calls = await stubAnthropic(page, () => ({
      text: aDiagramAnswer(FLOW, 'The second arrow was written twice.'),
    }));
    await giveKey(page);
    await createFromTemplate(page, 'Flowchart');
    await setSource(page, FLOW.replace('build --> ship', 'build --> --> ship'));
    await expect(problem(page)).toBeVisible();

    await problem(page).getByRole('button', { name: 'Fix with AI' }).click();
    await expect(review(page)).toBeVisible();
    // Claude was told what Mermaid reported, and asked for nothing else.
    expect(said(calls[0])).toContain('<error');
    expect(said(calls[0])).toContain('build --> --> ship');
    expect(said(calls[0])).toContain(
      'Fix the error so that the diagram renders. Change nothing else.',
    );
    await expect(diffLines(page, 'removed')).toHaveText([
      '    build --> --> ship[Ship it]',
    ]);
    await expect(diffLines(page, 'added')).toHaveText([
      '    build --> ship[Ship it]',
    ]);

    await review(page).getByRole('button', { name: 'Accept' }).click();
    await expect(problem(page)).toBeHidden();
    await expect(drawing(page)).toContainText('Ship it');
  });

  test('an answer that does not draw goes back to Claude once before it is shown', async ({
    page,
  }) => {
    const calls = await stubAnthropic(page, (_call, index) => ({
      text:
        index === 0
          ? aDiagramAnswer(
              WITH_REVIEW.replace(
                'review -- No --> build',
                'review -- No --> --> build',
              ),
              'I added a review step.',
            )
          : aDiagramAnswer(WITH_REVIEW, 'Fixed.'),
    }));
    await giveKey(page);
    await createFromTemplate(page, 'Flowchart');
    await setSource(page, FLOW);
    await expect(drawing(page)).toContainText('Ship it');

    await ask(page, 'Add a review step');
    await expect(review(page)).toBeVisible();
    expect(calls).toHaveLength(2);
    expect(said(calls[1])).toContain('<error');
    expect(said(calls[1])).toContain('review -- No --> --> build');
    // What is shown is the mended one, with what it set out to do.
    await expect(review(page)).toContainText('I added a review step.');
    await expect(review(page).getByRole('alert')).toBeHidden();
    await expect(diffLines(page, 'added')).toHaveText([
      '    build --> review{Reviewed?}',
      '    review -- Yes --> ship[Ship it]',
      '    review -- No --> build',
    ]);
  });

  test('says what is wrong with the key or the service, and what to do', async ({
    page,
  }) => {
    let status = 401;
    await stubAnthropic(page, () =>
      status === 401
        ? { status, type: 'authentication_error', message: 'invalid x-api-key' }
        : { status, type: 'overloaded_error', message: 'Overloaded' },
    );
    await createFromTemplate(page, 'Flowchart');

    // No key yet: the box says so, and where to add one.
    await promptBox(page).click();
    await expect(assistant(page)).toContainText(
      'The assistant uses your own Anthropic API key.',
    );
    await ask(page, 'Add a review step');
    await expect(assistant(page).getByRole('status')).toContainText(
      'Add your Anthropic API key in Settings to use the assistant.',
    );
    await expect(
      assistant(page).getByRole('link', { name: 'Open AI settings' }),
    ).toHaveAttribute('href', '/settings/ai');

    // A key Anthropic does not accept.
    await giveKey(page);
    await page.reload();
    await ask(page, 'Add a review step');
    await expect(assistant(page).getByRole('status')).toContainText(
      'Anthropic did not accept this API key.',
    );
    await expect(
      assistant(page).getByRole('link', { name: 'Open AI settings' }),
    ).toBeVisible();
    await expect(review(page)).toBeHidden();

    // Anthropic in trouble: nothing to do in Settings about that.
    await assistant(page).getByRole('button', { name: 'Dismiss' }).click();
    status = 529;
    await promptBox(page).press('Enter');
    await expect(assistant(page).getByRole('status')).toContainText(
      'Anthropic is having trouble at the moment.',
    );
    await expect(
      assistant(page).getByRole('link', { name: 'Open AI settings' }),
    ).toBeHidden();
  });

  test('asks the model that is chosen, and shows what Claude says when it draws nothing', async ({
    page,
  }) => {
    const calls = await stubAnthropic(page, () => ({
      text: 'Between which two steps should the review go?',
    }));
    await giveKey(page);
    await createFromTemplate(page, 'Flowchart');

    await assistant(page)
      .getByRole('button', { name: 'Model: Claude Sonnet 5.5' })
      .click();
    await page.getByRole('menuitemradio', { name: 'Claude Haiku 5.5' }).click();
    await expect(
      assistant(page).getByRole('button', { name: 'Model: Claude Haiku 5.5' }),
    ).toBeVisible();

    await ask(page, 'Add a review step');
    await expect(assistant(page).getByRole('status')).toContainText(
      'Between which two steps should the review go?',
    );
    expect(calls[0].body?.model).toBe('claude-haiku-5-5');
    await expect(review(page)).toBeHidden();
    // The request stays, to be made clearer.
    await expect(promptBox(page)).toHaveValue('Add a review step');
  });
});
