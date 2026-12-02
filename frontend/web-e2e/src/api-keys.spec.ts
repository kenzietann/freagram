import { type Locator, type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import { drawing } from './support/editor';

const CODE = 'flowchart TD\n    agent[Written by an agent] --> done[Done]\n';

const createdCard = (page: Page): Locator => page.locator('.created');
const keyRows = (page: Page): Locator =>
  page
    .getByRole('list')
    .filter({ has: page.locator('.key') })
    .getByRole('listitem');

async function openApiKeys(page: Page): Promise<void> {
  await page.goto('/settings/api-keys');
  await expect(
    page.getByRole('heading', { level: 2, name: 'API keys' }),
  ).toBeVisible();
}

/** Creates a key in the settings page and returns it (as shown, once). */
async function createKey(
  page: Page,
  name: string,
  options: { write?: boolean } = {},
): Promise<string> {
  await page.getByLabel('Name').fill(name);
  await page
    .getByRole('checkbox', { name: /Create and change diagrams/ })
    .setChecked(options.write === true);
  await page.getByRole('button', { name: 'Create key' }).click();
  const field = createdCard(page).getByRole('textbox', {
    name: 'Your new API key',
  });
  await expect(field).toHaveValue(/^fg[A-Za-z0-9]{10}_[A-Za-z0-9_-]{43}$/);
  return field.inputValue();
}

const bearer = (key: string) => ({ Authorization: `Bearer ${key}` });

test.describe('API keys', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity('Ada Lovelace'));
    await openApiKeys(page);
  });

  test('a key is shown once, then only its prefix', async ({ page }) => {
    await expect(page.getByText('No keys yet')).toBeVisible();

    const key = await createKey(page, 'Release bot');
    await expect(createdCard(page)).toContainText('Your new key “Release bot”');
    await expect(createdCard(page)).toContainText(
      'This is the only time it is shown',
    );
    // The field has focus with the key selected, ready to copy.
    await expect(
      createdCard(page).getByRole('textbox', { name: 'Your new API key' }),
    ).toBeFocused();

    const prefix = key.split('_')[0];
    await expect(keyRows(page)).toHaveCount(1);
    await expect(keyRows(page).first()).toContainText('Release bot');
    await expect(keyRows(page).first()).toContainText(`${prefix}_…`);
    await expect(keyRows(page).first()).toContainText('never used');
    await expect(keyRows(page).first()).toContainText('Read diagrams');
    await expect(keyRows(page).first()).not.toContainText(
      'Create and change diagrams',
    );

    await createdCard(page)
      .getByRole('button', { name: 'I have stored it' })
      .click();
    await expect(createdCard(page)).toBeHidden();

    // Gone for good: not on the page, and not after a reload either.
    await page.reload();
    await expect(keyRows(page)).toHaveCount(1);
    await expect(page.locator('body')).not.toContainText(key);
    await expect(createdCard(page)).toBeHidden();
  });

  test('an agent with a key works on the same diagrams as its owner', async ({
    page,
    request,
  }) => {
    const key = await createKey(page, 'Release bot', { write: true });

    // The agent creates a diagram through the REST API…
    const created = await request.post('/api/v1/diagrams', {
      headers: bearer(key),
      data: { title: 'From the API', code: CODE },
    });
    expect(created.status()).toBe(201);
    const diagram = (await created.json()) as { id: string; version: number };

    // …and the owner finds it in the web app.
    await page.goto('/');
    await page.getByRole('link', { name: 'From the API' }).click();
    await expect(drawing(page)).toContainText('Written by an agent');

    // The agent changes it, saying which version it started from.
    const updated = await request.patch(`/api/v1/diagrams/${diagram.id}`, {
      headers: bearer(key),
      data: {
        code: CODE.replace('Done', 'Reviewed'),
        version: diagram.version,
      },
    });
    expect(updated.status()).toBe(200);
    // A stale version is refused instead of overwriting.
    const stale = await request.patch(`/api/v1/diagrams/${diagram.id}`, {
      headers: bearer(key),
      data: { code: 'pie\n', version: diagram.version },
    });
    expect(stale.status()).toBe(409);
    expect(await stale.json()).toMatchObject({
      code: 'version_conflict',
      currentVersion: diagram.version + 1,
    });

    // The change is in the history under the key's name.
    await page.reload();
    await expect(drawing(page)).toContainText('Reviewed');
    await page.getByRole('button', { name: 'Version history' }).click();
    await expect(
      page.locator('fg-history-panel').getByRole('listitem').first(),
    ).toContainText('Release bot (API)');

    // And the key now shows as used.
    await openApiKeys(page);
    await expect(keyRows(page).first()).toContainText('last used');
  });

  test('a read-only key cannot change anything', async ({ page, request }) => {
    const key = await createKey(page, 'Dashboard');

    const list = await request.get('/api/v1/diagrams', {
      headers: bearer(key),
    });
    expect(list.status()).toBe(200);

    const attempt = await request.post('/api/v1/diagrams', {
      headers: bearer(key),
      data: { title: 'Should not exist' },
    });
    expect(attempt.status()).toBe(403);
    expect(await attempt.json()).toMatchObject({
      code: 'insufficient_scope',
      requiredScope: 'diagrams:write',
    });

    const who = await request.get('/api/v1/me', { headers: bearer(key) });
    expect(await who.json()).toMatchObject({
      user: { name: 'Ada Lovelace' },
      auth: { kind: 'apiKey', keyName: 'Dashboard', scopes: ['diagrams:read'] },
    });
  });

  test('revoking a key stops it at once', async ({ page, request }) => {
    const key = await createKey(page, 'Old laptop', { write: true });
    expect(
      (
        await request.get('/api/v1/diagrams', { headers: bearer(key) })
      ).status(),
    ).toBe(200);

    await page
      .getByRole('button', { name: 'Revoke the key Old laptop' })
      .click();
    const confirm = page.getByRole('alertdialog', {
      name: 'Revoke “Old laptop”?',
    });
    await expect(confirm).toContainText('stops working immediately');
    await confirm.getByRole('button', { name: 'Revoke key' }).click();
    await expect(page.getByText('“Old laptop” revoked')).toBeVisible();
    await expect(page.getByText('No keys yet')).toBeVisible();
    // The key that was still on display is cleared away with it.
    await expect(createdCard(page)).toBeHidden();

    const refused = await request.get('/api/v1/diagrams', {
      headers: bearer(key),
    });
    expect(refused.status()).toBe(401);
    expect(await refused.json()).toMatchObject({ code: 'invalid_api_key' });
  });

  test('asks for a name, and links to the API reference', async ({ page }) => {
    await page.getByRole('button', { name: 'Create key' }).click();
    await expect(page.getByRole('alert').first()).toContainText(
      'Give the key a name',
    );
    await expect(page.getByLabel('Name')).toBeFocused();

    const reference = page
      .getByRole('main')
      .getByRole('link', { name: 'API reference' });
    await expect(reference).toHaveAttribute('href', '/api/docs');
    // The top bar links to it from every page of the app, as the home page does.
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'API reference' }),
    ).toHaveAttribute('href', '/api/docs');
    const docs = await page.request.get('/api/docs');
    expect(docs.status()).toBe(200);
    expect(await docs.text()).toContain('Freagram API reference');
    const openapi = await page.request.get('/api/openapi.json');
    expect((await openapi.json()).info.title).toBe('Freagram API');
  });
});
