import { type Locator, type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  createFromTemplate,
  drawing,
  expectSaved,
  setSource,
} from './support/editor';
import { downloadFrom, inspectPng, inspectSvg } from './support/files';

/** One box and nothing else: every dark pixel in the picture is label text. */
const ONE_BOX = 'flowchart TD\n    only[Quarterly review]\n';

const exportDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Export diagram' });

async function openExport(
  page: Page,
  format: 'SVG' | 'PNG' | 'PDF',
): Promise<Locator> {
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('menuitem', { name: `${format}…` }).click();
  const dialog = exportDialog(page);
  await expect(dialog.getByRole('radio', { name: format })).toBeChecked();
  return dialog;
}

const download = (page: Page, dialog: Locator) =>
  downloadFrom(page, () =>
    dialog.getByRole('button', { name: 'Download' }).click(),
  );

/** The size the dialog promises for the PNG, e.g. "864 × 464 pixels". */
async function promisedPixels(dialog: Locator): Promise<[number, number]> {
  const text = (await dialog.locator('.group__note').textContent()) ?? '';
  const match = /(\d+) × (\d+) pixels/.exec(text);
  if (!match) throw new Error(`no pixel size in "${text}"`);
  return [Number(match[1]), Number(match[2])];
}

/** The page size the dialog promises for the PDF, e.g. "432 × 232 px". */
async function promisedPageSize(dialog: Locator): Promise<[number, number]> {
  const text = (await dialog.locator('.group__note').textContent()) ?? '';
  const match = /(\d+) × (\d+) px/.exec(text);
  if (!match) throw new Error(`no page size in "${text}"`);
  return [Number(match[1]), Number(match[2])];
}

/** Width and height of the (only) page of a PDF, in points. */
function mediaBox(pdf: string): [number, number] {
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf);
  if (!box) throw new Error('no page size in the PDF');
  return [Number(box[1]), Number(box[2])];
}

test.describe('export', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');
    await page.getByLabel('Diagram title').fill('Release plan: Q3 / v2');
    await page.getByLabel('Diagram title').press('Enter');
  });

  test('SVG is a self-contained, well-formed file', async ({ page }) => {
    const dialog = await openExport(page, 'SVG');
    const file = await download(page, dialog);
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Saved release-plan-q3-v2.svg')).toBeVisible();

    expect(file.name).toBe('release-plan-q3-v2.svg');
    const markup = file.bytes.toString('utf8');
    expect(markup.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(
      true,
    );

    const svg = await inspectSvg(page, markup);
    expect(svg.wellFormed).toBe(true);
    expect(svg.root).toBe('svg');
    expect(svg.namespace).toBe('http://www.w3.org/2000/svg');
    // Explicit size, matching the viewBox: it opens at 100 % everywhere.
    expect(svg.width).toBeGreaterThan(100);
    expect(svg.height).toBeGreaterThan(100);
    expect(svg.viewBox.slice(2)).toEqual([svg.width, svg.height]);
    expect(svg.text).toContain('Request received');
    // The app's font travels inside the file; nothing points back at the app.
    expect(markup).toContain('@font-face');
    expect(markup).toContain('data:font/woff2;base64,');
    expect(svg.externalReferences).toEqual([]);
    // Transparent unless asked otherwise.
    expect(svg.backgroundFill).toBeNull();
  });

  test('SVG options: solid background and portable text', async ({ page }) => {
    const dialog = await openExport(page, 'SVG');
    await dialog.getByRole('radio', { name: 'Solid' }).check();
    const withHtml = await inspectSvg(
      page,
      (await download(page, dialog)).bytes.toString('utf8'),
    );
    expect(withHtml.wellFormed).toBe(true);
    expect(withHtml.firstChildren.slice(0, 2)).toEqual(['style', 'rect']);
    expect(withHtml.backgroundFill).toBe('#ffffff');
    expect(withHtml.foreignObjects).toBeGreaterThan(0);

    const again = await openExport(page, 'SVG');
    await again.getByRole('checkbox', { name: /Portable text/ }).check();
    const portable = await inspectSvg(
      page,
      (await download(page, again)).bytes.toString('utf8'),
    );
    expect(portable.wellFormed).toBe(true);
    // Labels are real SVG text now: no embedded HTML left.
    expect(portable.foreignObjects).toBe(0);
    expect(portable.textElements).toBeGreaterThan(3);
    // (Wrapped labels are one <tspan> per word, so compare without spaces.)
    expect(portable.text.replace(/ /g, '')).toContain('Requestreceived');
    // The canvas itself was not replaced by the export's rendering.
    await expect(drawing(page).locator('foreignObject').first()).toBeAttached();
  });

  test('PNG comes in 1×, 2× and 4×, transparent or solid', async ({ page }) => {
    await setSource(page, ONE_BOX);
    await expect(drawing(page)).toContainText('Quarterly review');
    await expectSaved(page);

    // The dialog opens at 2×; that tells us the size at 1×.
    const first = await openExport(page, 'PNG');
    const [doubleWidth, doubleHeight] = await promisedPixels(first);
    const width = doubleWidth / 2;
    const height = doubleHeight / 2;
    await first.getByRole('button', { name: 'Cancel' }).click();

    for (const factor of [1, 2, 4]) {
      const dialog = await openExport(page, 'PNG');
      await dialog.getByRole('radio', { name: `${factor}×` }).check();
      // What the dialog promises…
      await expect(dialog.locator('.group__note')).toContainText(
        `${width * factor} × ${height * factor} pixels`,
      );
      const file = await download(page, dialog);
      expect(file.name).toBe('release-plan-q3-v2.png');

      // …is exactly what the file contains.
      const png = await inspectPng(page, file.bytes);
      expect([png.width, png.height]).toEqual([
        width * factor,
        height * factor,
      ]);
      // Transparent by default.
      expect(png.corner[3]).toBe(0);
      // The box is there, and so is its label (the only dark thing in it).
      expect(png.painted).toBeGreaterThan(png.width * png.height * 0.05);
      expect(png.dark).toBeGreaterThan(40 * factor);
    }

    const dialog = await openExport(page, 'PNG');
    await dialog.getByRole('radio', { name: 'Solid' }).check();
    const solid = await inspectPng(page, (await download(page, dialog)).bytes);
    // The default theme's surface is white.
    expect(solid.corner).toEqual([255, 255, 255, 255]);
    expect(solid.dark).toBeGreaterThan(40);
  });

  test('PNG uses the diagram theme for a solid background', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^Diagram theme:/ }).click();
    await page.getByRole('menuitemradio', { name: 'Blueprint' }).click();
    await expect(
      page.getByRole('button', { name: 'Diagram theme: Blueprint' }),
    ).toBeVisible();

    const dialog = await openExport(page, 'PNG');
    await dialog.getByRole('radio', { name: '1×' }).check();
    await dialog.getByRole('radio', { name: 'Solid' }).check();
    const png = await inspectPng(page, (await download(page, dialog)).bytes);
    expect(png.corner[3]).toBe(255);
    // A dark surface: nowhere near white.
    expect(png.corner[0] + png.corner[1] + png.corner[2]).toBeLessThan(200);
    expect(png.painted).toBeGreaterThan(1000);
  });

  test('PDF is one page the size of the diagram', async ({ page }) => {
    const dialog = await openExport(page, 'PDF');
    const [width, height] = await promisedPageSize(dialog);

    const file = await download(page, dialog);
    expect(file.name).toBe('release-plan-q3-v2.pdf');
    const pdf = file.bytes.toString('latin1');
    expect(pdf.startsWith('%PDF-1.')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);

    // 96 px to the inch on screen, 72 pt to the inch in a PDF.
    const [pageWidth, pageHeight] = mediaBox(pdf);
    expect(pageWidth).toBeCloseTo(width * 0.75, 0);
    expect(pageHeight).toBeCloseTo(height * 0.75, 0);
    // It carries a picture of the diagram, not an empty page.
    expect(pdf).toContain('/Subtype /Image');
    expect(file.bytes.length).toBeGreaterThan(5_000);
  });

  test('copies the Mermaid code to the clipboard', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const code = 'flowchart LR\n    copy[Copy me] --> paste[Paste me]\n';
    await setSource(page, code);
    await expect(drawing(page)).toContainText('Paste me');

    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('menuitem', { name: 'Copy Mermaid code' }).click();
    await expect(page.getByText('Mermaid code copied')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      code,
    );
  });

  test('the dialog can be cancelled and switches between formats', async ({
    page,
  }) => {
    const dialog = await openExport(page, 'PNG');
    await expect(
      dialog.getByRole('group', { name: 'Resolution' }),
    ).toBeVisible();
    await dialog.getByRole('radio', { name: 'PDF' }).check();
    await expect(
      dialog.getByRole('group', { name: 'Resolution' }),
    ).toBeHidden();
    await expect(
      dialog.getByRole('group', { name: 'Background' }),
    ).toBeHidden();
    await dialog.getByRole('radio', { name: 'SVG' }).check();
    await expect(
      dialog.getByRole('group', { name: 'Background' }),
    ).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    // Focus goes back to where the user was.
    await expect(page.getByRole('button', { name: 'Export' })).toBeFocused();
  });
});
