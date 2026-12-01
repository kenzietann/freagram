/** A finished image, as it is sent to the client. */
export interface RenderedImage {
  mimeType: string;
  bytes: Buffer;
  width: number;
  height: number;
  /** PNG: the scale actually used. */
  scale: number;
}

/**
 * A small least-recently-used cache of rendered images, bounded by entry
 * count and by total size.
 *
 * Agents tend to ask for the same picture of the same version of a diagram
 * again and again; drawing it once is enough. The key includes the diagram's
 * version and every option, so an entry is never stale — it is simply never
 * asked for again once the diagram changes.
 */
export class RenderCache {
  private readonly entries = new Map<string, RenderedImage>();
  private bytes = 0;

  constructor(
    private readonly maxEntries = 128,
    private readonly maxBytes = 64 * 1024 * 1024,
  ) {}

  get(key: string): RenderedImage | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    // Re-insert: a Map iterates in insertion order, so this marks it newest.
    this.entries.delete(key);
    this.entries.set(key, hit);
    return hit;
  }

  set(key: string, image: RenderedImage): void {
    const size = image.bytes.length;
    // Something that would crowd everything else out is not worth keeping.
    if (size > this.maxBytes / 4) return;
    const existing = this.entries.get(key);
    if (existing) {
      this.bytes -= existing.bytes.length;
      this.entries.delete(key);
    }
    this.entries.set(key, image);
    this.bytes += size;
    while (this.entries.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.bytes -= this.entries.get(oldest)?.bytes.length ?? 0;
      this.entries.delete(oldest);
    }
  }

  get size(): number {
    return this.entries.size;
  }

  get totalBytes(): number {
    return this.bytes;
  }
}
