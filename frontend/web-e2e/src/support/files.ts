import { readFile } from 'node:fs/promises';
import { type Download, type Page, expect } from '@playwright/test';

export interface SavedFile {
  name: string;
  bytes: Buffer;
}

/** Runs `action` and returns the file the browser downloaded because of it. */
export async function downloadFrom(
  page: Page,
  action: () => Promise<void>,
): Promise<SavedFile> {
  const pending = page.waitForEvent('download');
  await action();
  const download: Download = await pending;
  const failure = await download.failure();
  expect(failure, 'the download should succeed').toBeNull();
  return {
    name: download.suggestedFilename(),
    bytes: await readFile(await download.path()),
  };
}

export interface PngFacts {
  width: number;
  height: number;
  /** RGBA of the top-left pixel: the background. */
  corner: [number, number, number, number];
  /** Pixels that are not the background colour. */
  painted: number;
  /** Opaque, near-black pixels: text and lines in the light themes. */
  dark: number;
}

/** Decodes a PNG in the browser and reports what is in it. */
export function inspectPng(page: Page, bytes: Buffer): Promise<PngFacts> {
  return page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (character) =>
      character.charCodeAt(0),
    );
    const bitmap = await createImageBitmap(
      new Blob([data], { type: 'image/png' }),
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2d context');
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const corner: [number, number, number, number] = [
      pixels[0],
      pixels[1],
      pixels[2],
      pixels[3],
    ];
    let painted = 0;
    let dark = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      const [r, g, b, a] = [
        pixels[index],
        pixels[index + 1],
        pixels[index + 2],
        pixels[index + 3],
      ];
      if (
        r !== corner[0] ||
        g !== corner[1] ||
        b !== corner[2] ||
        a !== corner[3]
      ) {
        painted++;
      }
      if (a > 200 && r < 90 && g < 90 && b < 90) dark++;
    }
    return {
      width: bitmap.width,
      height: bitmap.height,
      corner,
      painted,
      dark,
    };
  }, bytes.toString('base64'));
}

export interface SvgFacts {
  wellFormed: boolean;
  root: string;
  namespace: string | null;
  width: number;
  height: number;
  viewBox: number[];
  /** Tag names of the first children, in order. */
  firstChildren: string[];
  backgroundFill: string | null;
  foreignObjects: number;
  textElements: number;
  /** Visible text (style sheets left out), whitespace collapsed. */
  text: string;
  /** References that would need the network or the app to resolve. */
  externalReferences: string[];
}

/** Parses an SVG file as strict XML, the way any other program would. */
export function inspectSvg(page: Page, markup: string): Promise<SvgFacts> {
  return page.evaluate((source) => {
    const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
    const root = parsed.documentElement;
    const background = root.querySelector(':scope > rect');
    const external: string[] = [];
    for (const element of Array.from(root.querySelectorAll('*'))) {
      for (const attribute of Array.from(element.attributes)) {
        if (!/^(href|xlink:href|src)$/.test(attribute.name)) continue;
        if (!/^(#|data:)/.test(attribute.value)) external.push(attribute.value);
      }
    }
    for (const match of source.matchAll(/url\(\s*["']?([^"')]+)/g)) {
      if (!/^(#|data:)/.test(match[1])) external.push(match[1]);
    }
    // What a reader sees: everything except the embedded style sheets.
    const visible = root.cloneNode(true) as Element;
    for (const style of Array.from(visible.getElementsByTagName('style'))) {
      style.remove();
    }
    const text = (visible.textContent ?? '').replace(/\s+/g, ' ').trim();
    return {
      wellFormed: parsed.getElementsByTagName('parsererror').length === 0,
      root: root.localName,
      namespace: root.namespaceURI,
      width: Number(root.getAttribute('width')),
      height: Number(root.getAttribute('height')),
      viewBox: (root.getAttribute('viewBox') ?? '').split(/\s+/).map(Number),
      firstChildren: Array.from(root.children)
        .slice(0, 3)
        .map((child) => child.localName),
      backgroundFill: background?.getAttribute('fill') ?? null,
      foreignObjects: root.getElementsByTagName('foreignObject').length,
      textElements: root.getElementsByTagName('text').length,
      text,
      externalReferences: external,
    };
  }, markup);
}
