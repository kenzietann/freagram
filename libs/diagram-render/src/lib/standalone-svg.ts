import { CHANGES_ATTRIBUTE, CHANGE_ATTRIBUTE } from './changes';
import { FOCUS_ATTRIBUTE, ROLE_ATTRIBUTE } from './focus';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';

export interface DrawingSource {
  /** The rendered (already sanitised) diagram. It is cloned, never modified. */
  svg: SVGSVGElement;
  width: number;
  height: number;
}

export interface StandaloneSvgOptions {
  /** A CSS colour painted behind the diagram, or null for transparent. */
  background: string | null;
  /** Space around the drawing, in pixels. */
  padding?: number;
  /** `@font-face` rules to embed so text looks right outside the app. */
  fontCss?: string;
}

export interface StandaloneSvg {
  /** Complete SVG document, ready to save or to load as an image. */
  markup: string;
  width: number;
  height: number;
}

export const DEFAULT_EXPORT_PADDING = 16;

/**
 * Size of an exported picture: the drawing plus its margin, in whole pixels,
 * so that a file, the bitmap made from it and the size shown to the user all
 * agree exactly.
 */
export function exportSize(
  drawing: { width: number; height: number },
  padding = DEFAULT_EXPORT_PADDING,
): { width: number; height: number } {
  return {
    width: Math.ceil(drawing.width + padding * 2),
    height: Math.ceil(drawing.height + padding * 2),
  };
}

/**
 * Turns the on-screen drawing into a self-contained SVG document: explicit
 * pixel size, XML namespaces, optional background, embedded fonts. It no
 * longer depends on the page it came from.
 */
export function standaloneSvg(
  source: DrawingSource,
  options: StandaloneSvgOptions,
): StandaloneSvg {
  const padding = options.padding ?? DEFAULT_EXPORT_PADDING;
  const clone = source.svg.cloneNode(true) as SVGSVGElement;
  // A part being looked at is the page's business, not the drawing's.
  clone.removeAttribute(FOCUS_ATTRIBUTE);
  clone.removeAttribute(CHANGES_ATTRIBUTE);
  for (const marked of clone.querySelectorAll(`[${CHANGE_ATTRIBUTE}]`)) {
    marked.removeAttribute(CHANGE_ATTRIBUTE);
  }
  for (const marked of clone.querySelectorAll(`[${ROLE_ATTRIBUTE}]`)) {
    marked.removeAttribute(ROLE_ATTRIBUTE);
  }

  const [minX, minY, boxWidth, boxHeight] = viewBoxOf(clone, source);
  const x = minX - padding;
  const y = minY - padding;
  const { width, height } = exportSize(
    { width: boxWidth, height: boxHeight },
    padding,
  );

  // The serializer declares the SVG namespace itself; an `xmlns` attribute set
  // by hand would be written a second time, which is not well-formed XML.
  clone.removeAttribute('xmlns');
  clone.setAttributeNS(XMLNS_NS, 'xmlns:xlink', XLINK_NS);
  clone.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  // Sizing that only made sense inside the app's canvas.
  clone.style.removeProperty('max-width');
  clone.style.removeProperty('display');
  if (clone.getAttribute('style') === '') clone.removeAttribute('style');

  withoutRemoteContent(clone);

  const document = clone.ownerDocument;
  if (options.background) {
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(y));
    rect.setAttribute('width', String(width));
    rect.setAttribute('height', String(height));
    rect.setAttribute('fill', options.background);
    clone.insertBefore(rect, clone.firstChild);
  }
  if (options.fontCss) {
    const style = document.createElementNS(SVG_NS, 'style');
    style.textContent = options.fontCss;
    clone.insertBefore(style, clone.firstChild);
  }

  return {
    markup: new XMLSerializer().serializeToString(clone),
    width,
    height,
  };
}

function viewBoxOf(
  svg: SVGSVGElement,
  source: DrawingSource,
): [number, number, number, number] {
  const parts = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts && parts.length === 4 && parts.every(Number.isFinite)) {
    return parts as [number, number, number, number];
  }
  return [0, 0, source.width, source.height];
}

/** A file name that is safe on every operating system. */
export function exportFileName(title: string, extension: string): string {
  const base = title
    .normalize('NFKD')
    // Combining marks left over from decomposing accented letters.
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .toLowerCase();
  return `${base || 'diagram'}.${extension}`;
}

/** A reference that loads nothing from elsewhere: inline data or in-file. */
function isLocal(reference: string): boolean {
  const value = reference.trim().toLowerCase();
  return value === '' || value.startsWith('#') || value.startsWith('data:');
}

const REMOTE_URL = /url\(\s*(?!['"]?\s*(?:data:|#))[^)]*\)/gi;
const IMPORT = /@import[^;]*;?/gi;

/**
 * Takes out everything in a drawing that would fetch something from another
 * site when the file is opened: pictures, `<use>` of outside files, and
 * `url(…)` and `@import` in styles. Inside Freagram the page's CSP blocks
 * these; an exported file has no CSP, and a remote picture there would tell
 * whoever put it in the diagram who opened the file, and when.
 *
 * Links (`<a href>`) stay: they fetch nothing until someone clicks them.
 */
export function withoutRemoteContent(root: Element): void {
  const all = [root, ...Array.from(root.querySelectorAll('*'))];
  for (const element of all) {
    const tag = element.localName.toLowerCase();
    if (tag === 'a') continue;
    for (const name of ['href', 'xlink:href', 'src', 'srcset']) {
      const value = element.getAttribute(name);
      if (value === null || isLocal(value)) continue;
      if (tag === 'image' || tag === 'img') {
        element.remove();
        break;
      }
      element.removeAttribute(name);
    }
    const style = element.getAttribute('style');
    if (style && REMOTE_URL.test(style)) {
      element.setAttribute('style', style.replace(REMOTE_URL, 'none'));
    }
    REMOTE_URL.lastIndex = 0;
    if (tag === 'style' && element.textContent) {
      element.textContent = element.textContent
        .replace(IMPORT, '')
        .replace(REMOTE_URL, 'none');
    }
  }
}
