import { type Locator, type Page, expect } from '@playwright/test';

/** The CodeMirror document. */
export const source = (page: Page): Locator =>
  page.getByRole('textbox', { name: 'Mermaid source' });

/** The rendered diagram on the canvas. */
export const drawing = (page: Page): Locator =>
  page.locator('fg-diagram-canvas .surface svg');

export const problem = (page: Page): Locator => page.locator('.problem');

/** Replaces the whole source, like selecting everything and pasting. */
export async function setSource(page: Page, code: string): Promise<void> {
  await source(page).fill(code);
}

export async function expectSaved(page: Page): Promise<void> {
  await expect(page.locator('fg-save-status')).toHaveText('Saved');
}

/** Opens the gallery from the dashboard and creates a diagram; ends in the editor. */
export async function createFromTemplate(
  page: Page,
  template: string,
): Promise<void> {
  await page.getByRole('button', { name: 'New diagram' }).first().click();
  const gallery = page.getByRole('dialog', { name: 'New diagram' });
  await gallery
    .getByRole('button', { name: new RegExp(`^${template}`) })
    .click();
  await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
  await expect(drawing(page)).toBeVisible();
}

export async function backToDashboard(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Back to all diagrams' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'All diagrams' }),
  ).toBeVisible();
}

export function diagramIdOf(page: Page): string {
  const match = /\/d\/([0-9a-f-]{36})/.exec(page.url());
  if (!match) throw new Error(`not on an editor page: ${page.url()}`);
  return match[1];
}

/** The CSRF token of the signed-in browser, for direct API calls in tests. */
export async function csrfToken(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const cookie = cookies.find((candidate) => candidate.name === 'fg_csrf');
  if (!cookie) throw new Error('not signed in');
  return decodeURIComponent(cookie.value);
}

/** The element's box on the page; fails the test if it is not laid out. */
export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element is not visible');
  return box;
}

interface CanvasState {
  id: string | null;
  error: string | null;
  busy: string | null;
  elements: number;
}

function canvasState(page: Page): Promise<CanvasState> {
  return page.evaluate(() => ({
    id: document.querySelector('fg-diagram-canvas .surface svg')?.id ?? null,
    error:
      document.querySelector('.problem__message')?.textContent?.trim() ?? null,
    busy:
      document
        .querySelector('fg-diagram-canvas .viewport')
        ?.getAttribute('aria-busy') ?? null,
    elements: document.querySelectorAll('fg-diagram-canvas .surface svg *')
      .length,
  }));
}

/**
 * Replaces the source and waits for the outcome: resolves to null when a new
 * drawing appeared, or to a description of what went wrong.
 */
export async function renderSource(
  page: Page,
  code: string,
  timeoutMs = 20_000,
): Promise<string | null> {
  const before = (await canvasState(page)).id;
  await setSource(page, code);

  const deadline = Date.now() + timeoutMs;
  let state = await canvasState(page);
  let errorPolls = 0;
  while (Date.now() < deadline) {
    state = await canvasState(page);
    const settled = state.busy === 'false';
    if (settled && !state.error && state.id !== before) break;
    // An error that outlives the render debounce is real.
    errorPolls = settled && state.error ? errorPolls + 1 : 0;
    if (errorPolls >= 8) break;
    // A deliberate poll: there is no single element to wait for, the
    // outcome is "a new drawing OR a lasting error".
    // eslint-disable-next-line playwright/no-wait-for-timeout
    await page.waitForTimeout(100);
  }

  if (state.error) return state.error;
  if (state.id === before) return 'never rendered';
  if (state.elements < 3) return 'drew nothing';
  return null;
}
