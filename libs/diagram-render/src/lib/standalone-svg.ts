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
