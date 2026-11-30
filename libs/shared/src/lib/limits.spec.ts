import {
  MAX_DIAGRAM_BYTES,
  isWithinDiagramLimit,
  utf8ByteLength,
} from './limits';

describe('diagram size limits', () => {
  it('measures UTF-8 bytes rather than characters', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('漢')).toBe(3);
    expect(utf8ByteLength('🙂')).toBe(4);
  });

  it('accepts a diagram of exactly 1 MB and rejects one byte more', () => {
    expect(isWithinDiagramLimit('a'.repeat(MAX_DIAGRAM_BYTES))).toBe(true);
    expect(isWithinDiagramLimit('a'.repeat(MAX_DIAGRAM_BYTES + 1))).toBe(false);
  });

  it('counts multi-byte characters against the limit', () => {
    const justOver = '漢'.repeat(Math.floor(MAX_DIAGRAM_BYTES / 3) + 1);
    expect(justOver.length).toBeLessThan(MAX_DIAGRAM_BYTES);
    expect(isWithinDiagramLimit(justOver)).toBe(false);
    expect(isWithinDiagramLimit('漢'.repeat(1000))).toBe(true);
  });
});
