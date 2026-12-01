/**
 * Diagram text is set in the app's own web font. A saved SVG or a bitmap
 * drawn from it cannot load fonts from the page, so the font files the text
 * actually needs are embedded as data: URLs.
 */

const FAMILY = 'Plus Jakarta Sans Variable';
const cache = new Map<string, Promise<string | null>>();

interface FontFaceSource {
  css: string;
  url: string;
  ranges: Array<[number, number]>;
}

/** `U+0000-00FF, U+0131, U+20??` → numeric ranges. */
export function parseUnicodeRange(value: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const part of value.split(',')) {
    const match = /U\+([0-9A-F?]{1,6})(?:-([0-9A-F]{1,6}))?/i.exec(part.trim());
    if (!match) continue;
    if (match[1].includes('?')) {
      ranges.push([
        parseInt(match[1].replace(/\?/g, '0'), 16),
        parseInt(match[1].replace(/\?/g, 'F'), 16),
      ]);
    } else {
      const start = parseInt(match[1], 16);
      ranges.push([start, match[2] ? parseInt(match[2], 16) : start]);
    }
  }
  return ranges;
}

export function rangesCover(
  ranges: ReadonlyArray<readonly [number, number]>,
  text: string,
): boolean {
  if (ranges.length === 0) return true; // no unicode-range: covers everything
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (ranges.some(([start, end]) => code >= start && code <= end))
      return true;
  }
  return false;
}

/** (Not every environment that has style sheets has this class.) */
function isFontFaceRule(rule: CSSRule): rule is CSSFontFaceRule {
  return (
    typeof CSSFontFaceRule !== 'undefined' && rule instanceof CSSFontFaceRule
  );
}

function fontFaces(): FontFaceSource[] {
  const found: FontFaceSource[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // a cross-origin stylesheet: not ours
    }
    for (const rule of Array.from(rules)) {
      if (!isFontFaceRule(rule)) continue;
      const style = rule.style;
      const family = style.getPropertyValue('font-family').replace(/["']/g, '');
      if (family.trim() !== FAMILY) continue;
      if (style.getPropertyValue('font-style').trim() === 'italic') continue;
      const url = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(
        style.getPropertyValue('src'),
      )?.[1];
      if (!url) continue;
      found.push({
        css: rule.cssText,
        url: new URL(url, sheet.href ?? document.baseURI).toString(),
        ranges: parseUnicodeRange(style.getPropertyValue('unicode-range')),
      });
    }
  }
  return found;
}

async function toDataUrl(url: string): Promise<string | null> {
  // Already inline (the renderer's page ships its fonts that way).
  if (url.startsWith('data:')) return url;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return `data:font/woff2;base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

/**
 * `@font-face` rules, with the font data inlined, for the parts of the font
 * that `text` uses. Resolves to an empty string if the font cannot be read —
 * the export then simply falls back to a system font.
 */
export async function embeddedFontCss(text: string): Promise<string> {
  const needed = fontFaces().filter((face) => rangesCover(face.ranges, text));
  const rules = await Promise.all(
    needed.map(async (face) => {
      let pending = cache.get(face.url);
      if (!pending) {
        pending = toDataUrl(face.url);
        cache.set(face.url, pending);
      }
      const data = await pending;
      // Swap the file reference for the inlined data, keep everything else.
      return data
        ? face.css.replace(/url\(\s*["']?[^"')]+["']?\s*\)/, `url("${data}")`)
        : '';
    }),
  );
  return rules.filter(Boolean).join('\n');
}
