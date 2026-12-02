import { type Page, type Route, expect, test } from '@playwright/test';
import { watchForLeaks } from './support/anthropic';
import { newIdentity, signIn } from './support/auth';
import { createFromTemplate, drawing, source } from './support/editor';

/** A made-up Mistral key. It opens nothing anywhere. */
const KEY = 'e2e-test-mistral-key-not-a-real-one-0000';
const MISTRAL = 'https://api.mistral.ai/v1';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

/** A stand-in for Mistral's API, at the network: it streams like the real one. */
async function stubMistral(page: Page, answer: string) {
  const calls: Array<{ path: string; auth: string; body: unknown }> = [];
  await page.route(`${MISTRAL}/**`, async (route: Route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const path = new URL(request.url()).pathname;
    calls.push({
      path,
      auth: request.headers()['authorization'] ?? '',
      body: request.postDataJSON?.() ?? null,
    });
    if (path.endsWith('/models')) {
      await route.fulfill({
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify({
          data: [
            { id: 'mistral-medium-latest' },
            { id: 'mistral-small-latest' },
          ],
        }),
      });
      return;
    }
    const chunks = answer.match(/[\s\S]{1,24}/g) ?? [];
    const body = [
      ...chunks.map(
        (piece) =>
          `data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`,
      ),
      `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 90, completion_tokens: 30 } })}\n\n`,
      'data: [DONE]\n\n',
    ].join('');
    await route.fulfill({
      headers: { ...CORS, 'content-type': 'text/event-stream' },
      body,
    });
  });
  return calls;
}

test.describe('assistant with another provider', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
  });

  test('Mistral is chosen, its key checked, and it writes the diagram', async ({
    page,
  }) => {
    const leaks = watchForLeaks(page, KEY);
    const calls = await stubMistral(
      page,
      'Here is the release flow.\n\n```mermaid\nflowchart LR\n    plan[Plan] --> ship[Ship it]\n```',
    );

    await page.goto('/settings/ai');
    await page.locator('input[name="ai-provider"][value="mistral"]').check();
    await expect(
      page.getByRole('heading', { name: 'Your Mistral API key' }),
    ).toBeVisible();
    await page.getByLabel('API key', { exact: true }).fill(KEY);
    await page.getByRole('button', { name: 'Save key' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'The key works' }),
    ).toContainText('The key works, and can use mistral-medium-latest.');
    await page
      .getByRole('button', { name: 'Show the models your key can use' })
      .click();
    await page
      .getByLabel('Models your key can use')
      .selectOption('mistral-small-latest');

    await page.goto('/');
    await createFromTemplate(page, 'Blank diagram');
    const box = page.getByRole('region', { name: 'Diagram assistant' });
    await box.getByRole('textbox').fill('A release flow');
    await box.getByRole('textbox').press('Enter');
    const review = page.getByRole('dialog', {
      name: 'Review the proposed change',
    });
    await expect(review).toBeVisible();
    await review.getByRole('button', { name: 'Accept' }).click();
    await expect(source(page)).toContainText('plan[Plan] --> ship[Ship it]');
    await expect(drawing(page)).toContainText('Ship it');

    const asked = calls.find((call) => call.path.endsWith('/chat/completions'));
    expect(asked?.auth).toBe(`Bearer ${KEY}`);
    expect(asked?.body).toMatchObject({
      model: 'mistral-small-latest',
      stream: true,
    });
    // The key went to Mistral and nowhere else.
    expect(leaks.filter((leak) => !leak.includes('api.mistral.ai'))).toEqual(
      [],
    );
  });
});
