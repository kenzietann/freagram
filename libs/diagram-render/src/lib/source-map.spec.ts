import { buildSourceMap } from './source-map';

const lines = (...parts: string[]) => parts.join('\n');

describe('buildSourceMap', () => {
  it('is the identity for plain diagrams', () => {
    const code = lines('flowchart TD', '  A --> B', '  B --> C');
    const map = buildSourceMap(code);
    expect(map.processed).toBe(code);
    expect(map.toOriginal(3)).toEqual({ line: 3, column: 0 });
    expect(map.toOriginal(2, 4)).toEqual({ line: 2, column: 4 });
  });

  it('accounts for removed comment lines', () => {
    const code = lines(
      'flowchart TD', // 1
      '  %% the happy path', // 2 (removed)
      '  A --> B', // 3
      '%% another note', // 4 (removed)
      '  B --x-> C', // 5
    );
    const map = buildSourceMap(code);
    expect(map.processed).toBe(
      lines('flowchart TD', '  A --> B', '  B --x-> C'),
    );
    expect(map.toOriginal(1).line).toBe(1);
    expect(map.toOriginal(2).line).toBe(3);
    expect(map.toOriginal(3).line).toBe(5);
  });

  it('accounts for blank lines swallowed together with a comment', () => {
    const code = lines(
      'flowchart TD',
      '',
      '',
      '%% note',
      '  A --> B',
      '  oops ->',
    );
    const map = buildSourceMap(code);
    // Mermaid's expression eats the blank lines in front of the comment too.
    expect(map.processed).toBe(lines('flowchart TD', '  A --> B', '  oops ->'));
    expect(map.toOriginal(3).line).toBe(6);
  });

  it('accounts for front matter', () => {
    const code = lines(
      '---', // 1
      'title: Checkout', // 2
      'config:', // 3
      '  theme: forest', // 4
      '---', // 5
      'flowchart TD', // 6
      '  A --> B', // 7
      '  B -> ->', // 8
    );
    const map = buildSourceMap(code);
    expect(map.processed.startsWith('flowchart TD')).toBe(true);
    expect(map.toOriginal(1).line).toBe(6);
    expect(map.toOriginal(3).line).toBe(8);
  });

  it('accounts for directives, including ones that span lines', () => {
    const code = lines(
      '%%{init: {"theme": "dark"}}%%', // 1
      'flowchart TD', // 2
      '  A --> B', // 3
      '%%{', // 4
      '  wrap', // 5
      '}%%', // 6
      '  B -> ->', // 7
    );
    const map = buildSourceMap(code);
    const processedLines = map.processed.split('\n');
    const errorLine =
      processedLines.findIndex((line) => line.includes('B -> ->')) + 1;
    expect(map.toOriginal(errorLine).line).toBe(7);
    const headerLine =
      processedLines.findIndex((line) => line.startsWith('flowchart')) + 1;
    expect(map.toOriginal(headerLine).line).toBe(2);
  });

  it('handles everything at once, with Windows line endings', () => {
    const code = [
      '---', // 1
      'title: Mixed', // 2
      '---', // 3
      '%%{init: {"flowchart": {"curve": "basis"}}}%%', // 4
      '%% leading comment', // 5
      'flowchart LR', // 6
      '  %% inner comment', // 7
      '  A --> B', // 8
      '  B ==> ', // 9
    ].join('\r\n');
    const map = buildSourceMap(code);
    const processedLines = map.processed.split('\n');
    expect(processedLines[0]).toBe('flowchart LR');
    expect(map.toOriginal(1).line).toBe(6);
    expect(map.toOriginal(2).line).toBe(8);
    expect(map.toOriginal(3).line).toBe(9);
  });

  it('can keep comments for the diagram types that parse them', () => {
    const code = lines('flowchart TD', '%% note', '  A --> B');
    const map = buildSourceMap(code, false);
    expect(map.processed).toBe(code);
    expect(map.toOriginal(3).line).toBe(3);
  });

  it('clamps out-of-range positions instead of throwing', () => {
    const map = buildSourceMap(lines('%% only', 'flowchart TD', '  A --> B'));
    expect(map.toOriginal(99).line).toBe(3);
    expect(map.toOriginal(0).line).toBe(2);
    expect(map.toOriginal(2, 999)).toEqual({ line: 3, column: 9 });
    expect(buildSourceMap('').toOriginal(1)).toEqual({ line: 1, column: 0 });
  });
});
