import type { StandaloneSvg } from './standalone-svg';

/** Browsers refuse canvases beyond roughly these limits. */
export const MAX_CANVAS_SIDE = 16_384;
export const MAX_CANVAS_AREA = 16_384 * 16_384;

/**
 * The scale that can actually be used: the requested one, reduced if the
 * resulting bitmap would be too large for a browser canvas.
 */
export function effectiveScale(
  width: number,
  height: number,
  requested: number,
): number {
  const bySide = MAX_CANVAS_SIDE / Math.max(width, height);
  const byArea = Math.sqrt(MAX_CANVAS_AREA / (width * height));
  const scale = Math.min(requested, bySide, byArea);
  // Two decimals, rounded down so the limit is never exceeded.
  return Math.max(0.01, Math.floor(scale * 100) / 100);
}

export interface RasterResult {
  blob: Blob;
  width: number;
  height: number;
  /** May be lower than requested for very large diagrams. */
  scale: number;
}

/** Raised when the browser will not let the drawing be read back as pixels. */
export class TaintedCanvasError extends Error {
  constructor() {
    super('The browser blocked reading the rendered image.');
    this.name = 'TaintedCanvasError';
  }
}

/** Draws a standalone SVG onto a canvas and returns it as a PNG. */
export async function rasterize(
  svg: StandaloneSvg,
  requestedScale: number,
): Promise<RasterResult> {
  const scale = effectiveScale(svg.width, svg.height, requestedScale);
  const image = new Image();
  image.decoding = 'async';
  // A data: URL keeps the image same-origin; a blob: URL would taint the
  // canvas in some browsers when the SVG contains HTML labels.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.markup)}`;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(svg.width * scale));
  canvas.height = Math.max(1, Math.round(svg.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the image.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve, reject) => {
    try {
      canvas.toBlob(resolve, 'image/png');
    } catch (error) {
      reject(error);
    }
  }).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'SecurityError') {
      throw new TaintedCanvasError();
    }
    throw error;
  });
  if (!blob) throw new TaintedCanvasError();
  return { blob, width: canvas.width, height: canvas.height, scale };
}
