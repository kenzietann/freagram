import { MAX_CANVAS_AREA, MAX_CANVAS_SIDE, effectiveScale } from './raster';

describe('effectiveScale', () => {
  it('uses the requested scale when the bitmap fits', () => {
    expect(effectiveScale(800, 600, 1)).toBe(1);
    expect(effectiveScale(800, 600, 2)).toBe(2);
    expect(effectiveScale(800, 600, 4)).toBe(4);
  });

  it('reduces the scale when a side would exceed the canvas limit', () => {
    const scale = effectiveScale(10_000, 500, 4);
    expect(scale).toBeLessThan(4);
    expect(10_000 * scale).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    // …but not by more than necessary.
    expect(10_000 * (scale + 0.01)).toBeGreaterThan(MAX_CANVAS_SIDE);
  });

  it('reduces the scale when the area would exceed the canvas limit', () => {
    const scale = effectiveScale(12_000, 12_000, 4);
    expect(12_000 * scale * 12_000 * scale).toBeLessThanOrEqual(
      MAX_CANVAS_AREA,
    );
    expect(scale).toBeGreaterThan(1);
  });

  it('can go below 1× for enormous diagrams, but never to zero', () => {
    expect(effectiveScale(100_000, 2_000, 1)).toBeCloseTo(0.16, 2);
    expect(effectiveScale(10_000_000, 10_000_000, 4)).toBe(0.01);
  });
});
