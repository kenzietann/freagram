import { presenceColor, textChange, textHash } from './collab';

function apply(before: string, after: string): string {
  const change = textChange(before, after);
  if (!change) return before;
  return (
    before.slice(0, change.index) +
    change.insert +
    before.slice(change.index + change.remove)
  );
}

describe('textChange', () => {
  it('finds nothing to do for identical texts', () => {
    expect(textChange('same', 'same')).toBeNull();
    expect(textChange('', '')).toBeNull();
  });

  it.each([
    [
      'an insertion in the middle',
      'flowchart TD\n  A --> B\n',
      'flowchart TD\n  A --> X --> B\n',
    ],
    ['a deletion', 'A --> B --> C', 'A --> C'],
    ['an append', 'A', 'A --> B'],
    ['a prepend', 'B', 'A --> B'],
    ['a replacement', 'flowchart TD', 'flowchart LR'],
    ['a change from nothing', '', 'pie'],
    ['a change to nothing', 'pie', ''],
    ['repeated characters', 'aaaa', 'aaaaa'],
    ['a repeated block', 'ab ab ab', 'ab ab'],
    ['a complete rewrite', 'one thing', 'something else'],
  ])(
    'describes %s as one edit that reproduces the new text',
    (_label, before, after) => {
      expect(apply(before, after)).toBe(after);
    },
  );

  it('touches as little as possible', () => {
    expect(
      textChange('flowchart TD\n  A --> B\n', 'flowchart LR\n  A --> B\n'),
    ).toEqual({
      index: 10,
      remove: 2,
      insert: 'LR',
    });
    expect(textChange('A --> B', 'A --> B --> C')).toEqual({
      index: 7,
      remove: 0,
      insert: ' --> C',
    });
  });

  it('never splits a surrogate pair', () => {
    // 😀 and 😁 share their first UTF-16 unit.
    const before = 'a😀b';
    const after = 'a😁b';
    const change = textChange(before, after);
    expect(change).toEqual({ index: 1, remove: 2, insert: '😁' });
    expect(apply(before, after)).toBe(after);

    // …and pairs that share their second unit.
    const one = 'x\u{1F600}';
    const two = 'x\u{1F700}';
    expect(apply(one, two)).toBe(two);
    const edit = textChange(one, two);
    expect(edit?.insert).toBe('\u{1F700}');
  });
});

describe('textHash', () => {
  const FIXED = ['wvjl67o803', '1guuo3poulb', '2b72ip4s65d'];
  it('is the same for the same text and different for different texts', () => {
    const code = 'flowchart TD\n  A --> B\n';
    expect(textHash(code)).toBe(textHash(code));
    expect(textHash(code)).not.toBe(textHash(`${code} `));
    expect(textHash('')).not.toBe(textHash(' '));
    expect(textHash('ab')).not.toBe(textHash('ba'));
  });

  it('is short and made of plain characters', () => {
    expect(textHash('x'.repeat(100_000))).toMatch(/^[0-9a-z]{1,11}$/);
  });

  it('has a fixed value (the server and the browser must agree)', () => {
    expect([textHash(''), textHash('a'), textHash('日本語 😀')]).toEqual(FIXED);
  });
});

describe('presenceColor', () => {
  it('gives each person a stable colour', () => {
    const ada = presenceColor('0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11');
    expect(presenceColor('0b5a4c8e-2f0b-4d67-9f43-0b8f3c1a2d11')).toEqual(ada);
    expect(ada.color).toMatch(/^hsl\(\d+ 68% 38%\)$/);
    expect(ada.colorLight).toMatch(/^hsl\(\d+ 68% 38% \/ 0\.22\)$/);
  });

  it('spreads people over several colours', () => {
    const colors = new Set(
      Array.from(
        { length: 200 },
        (_unused, index) => presenceColor(`user-${index}`).color,
      ),
    );
    expect(colors.size).toBeGreaterThan(8);
  });
});
