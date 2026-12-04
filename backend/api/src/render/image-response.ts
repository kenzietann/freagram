import type { Response } from 'express';
import type { RenderedImage } from './render-cache';

/** A file name that is safe inside a Content-Disposition header. */
export function fileName(title: string, mimeType: string): string {
  const extension = mimeType === 'image/png' ? 'png' : 'svg';
  const base = title
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .toLowerCase();
  return `${base || 'diagram'}.${extension}`;
}

export function send(
  response: Response,
  image: RenderedImage,
  name: string,
): void {
  response.status(200);
  response.setHeader('Content-Type', image.mimeType);
  response.setHeader('Content-Length', String(image.bytes.length));
  response.setHeader('Content-Disposition', `inline; filename="${name}"`);
  response.setHeader('X-Diagram-Width', String(image.width));
  response.setHeader('X-Diagram-Height', String(image.height));
  response.setHeader('X-Diagram-Scale', String(image.scale));
  // The SVG is sanitised, and this makes sure of it: opened directly in a
  // browser it is a picture, never a document that can run or load anything.
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; sandbox",
  );
  response.end(image.bytes);
}

/** `"abc"`, `W/"abc"` or a list of them: does it name this ETag? */
export function matches(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header
    .split(',')
    .map((part) => part.trim().replace(/^W\//, ''))
    .some((candidate) => candidate === etag || candidate === '*');
}
