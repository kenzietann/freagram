import {
  type DiffLine,
  diffLines,
  diffStats,
  foldUnchanged,
  sameLines,
  splitLines,
} from './text-diff';

/** A comparison as people write one: `  same`, `- gone`, `+ new`. */
const shown = (lines: readonly DiffLine[]) =>
  lines.map(
    (line) =>
      `${line.type === 'same' ? ' ' : line.type === 'added' ? '+' : '-'} ${line.text}`,
  );

const text = (...lines: string[]) => lines.join('\n') + '\n';

/** Carries a comparison out: the new text, from the old one and the steps. */
function replay(lines: readonly DiffLine[]): {
  before: string[];
  after: string[];
} {
  return {
    before: lines.filter((line) => line.type !== 'added').map((l) => l.text),
    after: lines.filter((line) => line.type !== 'removed').map((l) => l.text),
  };
}

describe('splitLines', () => {
  it('takes a line break at the end for the end of the last line', () => {
    expect(splitLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitLines('a\nb')).toEqual(['a', 'b']);
    expect(splitLines('a\n\n')).toEqual(['a', '']);
    expect(splitLines('')).toEqual([]);
    expect(splitLines('\n')).toEqual(['']);
  });

  it('reads Windows line endings like any other', () => {
    expect(splitLines('a\r\nb\r\n')).toEqual(['a', 'b']);
  });
});

describe('sameLines', () => {
  it('looks past line endings and a missing last line break', () => {
    expect(sameLines('a\nb\n', 'a\nb')).toBe(true);
    expect(sameLines('a\r\nb\r\n', 'a\nb\n')).toBe(true);
    expect(sameLines('a\nb\n', 'a\nb \n')).toBe(false);
    expect(sameLines('a\n', 'a\n\n')).toBe(false);
    expect(sameLines('', '')).toBe(true);
  });
});

describe('diffLines', () => {
  it('finds nothing to report between two equal texts', () => {
    const lines = diffLines(
      text('flowchart TD', '  A --> B'),
      text('flowchart TD', '  A --> B'),
    );
    expect(shown(lines)).toEqual(['  flowchart TD', '    A --> B']);
    expect(diffStats(lines)).toEqual({ added: 0, removed: 0 });
  });

  it('shows a line that was added, with its place in both texts', () => {
    const lines = diffLines(
      text('flowchart TD', '  A --> B'),
      text('flowchart TD', '  A --> B', '  B --> C'),
    );
    expect(shown(lines)).toEqual([
      '  flowchart TD',
      '    A --> B',
      '+   B --> C',
    ]);
    expect(lines.map((line) => [line.before, line.after])).toEqual([
      [1, 1],
      [2, 2],
      [null, 3],
    ]);
  });

  it('shows a line that was removed', () => {
    const lines = diffLines(
      text('flowchart TD', '  A --> B', '  B --> C'),
      text('flowchart TD', '  B --> C'),
    );
    expect(shown(lines)).toEqual([
      '  flowchart TD',
      '-   A --> B',
      '    B --> C',
    ]);
    expect(lines[1]).toMatchObject({ before: 2, after: null });
    expect(lines[2]).toMatchObject({ before: 3, after: 2 });
  });

  it('shows a changed line as the old one, then the new one', () => {
    const lines = diffLines(
      text('flowchart TD', '  A[Start] --> B', '  B --> C'),
      text('flowchart TD', '  A[Begin] --> B', '  B --> C'),
    );
    expect(shown(lines)).toEqual([
      '  flowchart TD',
      '-   A[Start] --> B',
      '+   A[Begin] --> B',
      '    B --> C',
    ]);
    expect(diffStats(lines)).toEqual({ added: 1, removed: 1 });
  });

  it('puts all that went before all that came, within one change', () => {
    const lines = diffLines(text('a', 'b', 'c', 'z'), text('x', 'y', 'z'));
    expect(shown(lines)).toEqual(['- a', '- b', '- c', '+ x', '+ y', '  z']);
  });

  it('keeps apart changes that have something unchanged between them', () => {
    const lines = diffLines(
      text('one', 'two', 'three', 'four', 'five'),
      text('one', '2', 'three', 'four', '5', 'six'),
    );
    expect(shown(lines)).toEqual([
      '  one',
      '- two',
      '+ 2',
      '  three',
      '  four',
      '- five',
      '+ 5',
      '+ six',
    ]);
  });

  it('compares with nothing: all new, or all gone', () => {
    expect(shown(diffLines('', text('pie', '  "A": 1')))).toEqual([
      '+ pie',
      '+   "A": 1',
    ]);
    expect(shown(diffLines(text('pie'), ''))).toEqual(['- pie']);
    expect(diffLines('', '')).toEqual([]);
  });

  it('does not report line endings as changes', () => {
    const lines = diffLines('a\r\nb\r\n', 'a\nb\nc');
    expect(shown(lines)).toEqual(['  a', '  b', '+ c']);
  });

  it('finds the few lines that moved a block rather than calling everything new', () => {
    const before = Array.from({ length: 200 }, (_, index) => `line ${index}`);
    const after = [...before.slice(0, 50), 'inserted', ...before.slice(50)];
    after[150] = 'changed';
    const lines = diffLines(text(...before), text(...after));
    expect(diffStats(lines)).toEqual({ added: 2, removed: 1 });
  });

  it.each([
    [
      ['a', 'b', 'c'],
      ['c', 'b', 'a'],
    ],
    [['x'], ['a', 'x', 'b', 'x', 'c']],
    [
      ['a', 'a', 'a', 'b'],
      ['a', 'b', 'a', 'a'],
    ],
    [
      ['', '', 'a'],
      ['a', '', ''],
    ],
    [['only'], []],
  ])(
    'always describes how to get from one text to the other (%j → %j)',
    (before, after) => {
      // (Every line ended, so that an empty last line is a line.)
      const ended = (lines: string[]) =>
        lines.map((line) => `${line}\n`).join('');
      const lines = diffLines(ended(before), ended(after));
      expect(replay(lines)).toEqual({ before, after });
      // Numbers count up on both sides, without gaps.
      expect(
        lines.filter((l) => l.before !== null).map((l) => l.before),
      ).toEqual(before.map((_, index) => index + 1));
      expect(lines.filter((l) => l.after !== null).map((l) => l.after)).toEqual(
        after.map((_, index) => index + 1),
      );
    },
  );

  it('gives up on the smallest change for two texts with little in common, and stays correct', () => {
    const before = Array.from({ length: 1500 }, (_, index) => `old ${index}`);
    const after = Array.from({ length: 1500 }, (_, index) => `new ${index}`);
    const lines = diffLines(
      ['top', ...before, 'end'].join('\n'),
      ['top', ...after, 'end'].join('\n'),
    );
    expect(diffStats(lines)).toEqual({ added: 1500, removed: 1500 });
    expect(lines[0]).toMatchObject({ type: 'same', text: 'top' });
    expect(lines.at(-1)).toMatchObject({
      type: 'same',
      text: 'end',
      before: 1502,
      after: 1502,
    });
    expect(replay(lines).after).toEqual(['top', ...after, 'end']);
  });
});

describe('foldUnchanged', () => {
  const long = Array.from({ length: 30 }, (_, index) => `line ${index + 1}`);

  it('shows a change with a few lines around it, and folds the rest', () => {
    const after = [...long];
    after[14] = 'changed';
    const rows = foldUnchanged(diffLines(text(...long), text(...after)));
    expect(
      rows.map((row) =>
        row.kind === 'line'
          ? shown([row.line])[0]
          : `… ${row.lines.length} unchanged`,
      ),
    ).toEqual([
      '… 11 unchanged',
      '  line 12',
      '  line 13',
      '  line 14',
      '- line 15',
      '+ changed',
      '  line 16',
      '  line 17',
      '  line 18',
      '… 12 unchanged',
    ]);
  });

  it('keeps what it folds, to be unfolded', () => {
    const after = [...long, 'more'];
    const [fold] = foldUnchanged(diffLines(text(...long), text(...after)), 1);
    expect(fold.kind).toBe('unchanged');
    expect(fold.kind === 'unchanged' && fold.lines[0].text).toBe('line 1');
    expect(fold.kind === 'unchanged' && fold.lines.length).toBe(29);
  });

  it('does not fold a single line: the fold would take as much room', () => {
    const before = ['a', 'b', 'c', 'd', 'e'];
    const after = ['A', 'b', 'c', 'd', 'E'];
    const rows = foldUnchanged(diffLines(text(...before), text(...after)), 1);
    expect(rows.every((row) => row.kind === 'line')).toBe(true);
    expect(rows.length).toBe(7);
  });

  it('folds everything when nothing changed', () => {
    const rows = foldUnchanged(diffLines(text(...long), text(...long)));
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('unchanged');
  });
});
