import { embeddedFontCss, parseUnicodeRange, rangesCover } from './font-embed';

describe('parseUnicodeRange', () => {
  it('reads single code points, ranges and wildcards', () => {
    expect(parseUnicodeRange('U+0000-00FF, U+0131, U+20??')).toEqual([
      [0x0000, 0x00ff],
      [0x0131, 0x0131],
      [0x2000, 0x20ff],
    ]);
  });

  it('ignores rubbish', () => {
    expect(parseUnicodeRange('')).toEqual([]);
    expect(parseUnicodeRange('latin, cyrillic')).toEqual([]);
  });
});

describe('rangesCover', () => {
  const latin: Array<[number, number]> = [[0x0000, 0x00ff]];
  const cyrillic: Array<[number, number]> = [[0x0400, 0x04ff]];

  it('tells whether a font subset is needed for the text', () => {
    expect(rangesCover(latin, 'Checkout flow')).toBe(true);
    expect(rangesCover(cyrillic, 'Checkout flow')).toBe(false);
    expect(rangesCover(cyrillic, 'Схема оплаты')).toBe(true);
    expect(rangesCover(latin, 'Схема')).toBe(false);
  });

  it('treats a font without a unicode-range as covering everything', () => {
    expect(rangesCover([], '設計')).toBe(true);
  });
});

describe('embeddedFontCss', () => {
  it('quietly returns nothing when the font is not on the page', async () => {
    await expect(embeddedFontCss('Hello')).resolves.toBe('');
  });
});
