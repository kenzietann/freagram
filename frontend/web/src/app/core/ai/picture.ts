import type { AssistantImage } from './assistant';

/**
 * A picture to draw a diagram from: a photo of a whiteboard, a sketch, a
 * screenshot of an old diagram. It is made smaller here, in the browser,
 * before it is sent anywhere: models read a picture of this size as well as
 * a larger one, and a smaller one is faster and costs less.
 */
export interface Picture extends AssistantImage {
  /** A data: URL, to show it before it is sent. */
  preview: string;
}

/** The longest side of what is sent, in pixels (Claude's own guidance). */
export const PICTURE_SIDE = 1568;

/** Larger files than this are not read at all. */
export const MAX_PICTURE_BYTES = 25 * 1024 * 1024;

/** Why a file could not be used. */
export class PictureError extends Error {
  constructor(readonly reason: 'not-a-picture' | 'too-large' | 'unreadable') {
    super(reason);
    this.name = 'PictureError';
  }
}

/** The size to draw a picture at, so that its longest side fits. */
export function fitWithin(
  width: number,
  height: number,
  side = PICTURE_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The first picture among what was pasted or dropped, if any. */
export function firstPicture(
  items: Iterable<{ kind: string; type: string; getAsFile(): File | null }>,
): File | null {
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) return file;
    }
  }
  return null;
}

/**
 * Reads a picture file and makes it ready to send: no larger than
 * `PICTURE_SIDE`, as a JPEG on white (a transparent screenshot would
 * otherwise turn black).
 */
export async function readPicture(file: Blob): Promise<Picture> {
  if (!file.type.startsWith('image/')) throw new PictureError('not-a-picture');
  if (file.size > MAX_PICTURE_BYTES) throw new PictureError('too-large');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PictureError('unreadable');
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new PictureError('unreadable');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const preview = canvas.toDataURL('image/jpeg', 0.88);
    const data = preview.slice(preview.indexOf(',') + 1);
    if (data === '') throw new PictureError('unreadable');
    return { mediaType: 'image/jpeg', data, preview };
  } finally {
    bitmap.close();
  }
}
