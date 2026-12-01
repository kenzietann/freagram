import { RenderCache, type RenderedImage } from './render-cache';

const image = (bytes: number): RenderedImage => ({
  mimeType: 'image/png',
  bytes: Buffer.alloc(bytes),
  width: 1,
  height: 1,
  scale: 1,
});

describe('RenderCache', () => {
  it('returns what was stored', () => {
    const cache = new RenderCache();
    const stored = image(10);
    cache.set('a', stored);
    expect(cache.get('a')).toBe(stored);
    expect(cache.get('b')).toBeUndefined();
  });

  it('drops the least recently used entry when it is full', () => {
    const cache = new RenderCache(2, 1000);
    cache.set('a', image(1));
    cache.set('b', image(1));
    // Reading `a` makes `b` the one nobody has asked for longest.
    cache.get('a');
    cache.set('c', image(1));
    expect(cache.get('a')).toBeDefined();
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBeDefined();
    expect(cache.size).toBe(2);
  });

  it('stays within its size budget', () => {
    const cache = new RenderCache(100, 100);
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f']) cache.set(key, image(20));
    expect(cache.totalBytes).toBeLessThanOrEqual(100);
    expect(cache.size).toBe(5);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('f')).toBeDefined();
  });

  it('does not keep an image that would crowd everything else out', () => {
    const cache = new RenderCache(100, 100);
    cache.set('small', image(10));
    cache.set('huge', image(60));
    expect(cache.get('huge')).toBeUndefined();
    expect(cache.get('small')).toBeDefined();
  });

  it('accounts for an entry that is replaced', () => {
    const cache = new RenderCache(10, 1000);
    cache.set('a', image(100));
    cache.set('a', image(40));
    expect(cache.size).toBe(1);
    expect(cache.totalBytes).toBe(40);
  });
});
