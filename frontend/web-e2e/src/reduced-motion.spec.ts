import { type Page, expect, test } from '@playwright/test';

/** The size Mermaid gave the drawing of the homepage: its `viewBox`. */
async function drawnSize(page: Page): Promise<string | null> {
  await page.goto('/');
  const drawing = page.getByRole('img', { name: /The diagram the code draws/ });
  await expect(drawing).toBeVisible();
  return drawing.getAttribute('viewBox');
}

test.describe('reduced motion', () => {
  test('a diagram is laid out the same for people who ask for less motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const usual = await drawnSize(page);
    expect(usual).toMatch(/^[-\d.]+ [-\d.]+ [\d.]+ [\d.]+$/);

    // Mermaid measures what it draws while it draws it. Styles that are still
    // "on their way" at that moment (a transition, however short) give it
    // wrong sizes, and a drawing several times too large.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await drawnSize(page)).toBe(usual);
  });
});
