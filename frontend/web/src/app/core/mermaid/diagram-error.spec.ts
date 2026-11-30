import { toDiagramError } from './diagram-error';

const jison = (line: number, text: string) =>
  Object.assign(
    new Error(
      `Parse error on line ${line}:\n...A --> B  B -> ->\n-----------------^\nExpecting 'NEWLINE', got 'MINUS'`,
    ),
    { hash: { text, loc: { first_line: line, first_column: 4 } } },
  );

describe('toDiagramError', () => {
  it("reports the line and keeps Mermaid's detail", () => {
    const code = 'flowchart TD\n  A --> B\n  B -> ->';
    const error = toDiagramError(jison(3, '->'), code);
    expect(error.line).toBe(3);
    expect(error.message).toBe('Parse error');
    expect(error.detail).toContain("Expecting 'NEWLINE'");
  });

  it('maps the line back past comments and front matter', () => {
    const code = [
      '---', // 1
      'title: x', // 2
      '---', // 3
      'flowchart TD', // 4
      '%% note', // 5
      '  A --> B', // 6
      '  B -> ->', // 7
    ].join('\n');
    // Mermaid parsed "flowchart TD / A --> B / B -> ->": the error is on its line 3.
    expect(toDiagramError(jison(3, '->'), code).line).toBe(7);
  });

  it('uses the comment-preserving mapping when that is where the token is', () => {
    const code = [
      'flowchart TD',
      '%% note',
      '  A --> B',
      '  B oops C',
      '  D --> E',
    ].join('\n');
    // A parser that kept the comment reports line 4; with comments stripped
    // line 4 would be "D --> E", which does not contain the token.
    expect(toDiagramError(jison(4, 'oops'), code).line).toBe(4);
  });

  it('explains an unknown diagram type and points at the first real line', () => {
    const error = toDiagramError(
      new Error(
        'No diagram type detected matching given configuration for text: hello',
      ),
      '%% comment\nhello world',
    );
    expect(error.message).toContain('Unknown diagram type');
    expect(error.line).toBe(2);
  });

  it('reads line and column from prose-style messages', () => {
    const error = toDiagramError(
      new Error('Parsing failed: unexpected token at line 2, column 7'),
      'pie\n  "a" ; 3',
    );
    expect(error).toMatchObject({ line: 2, column: 7 });
  });

  it('copes with errors that carry no position or no message', () => {
    expect(toDiagramError(new Error('Something broke'), 'x')).toEqual({
      message: 'Something broke',
      detail: null,
      line: null,
      column: null,
    });
    expect(toDiagramError(undefined, 'x').message).toBe(
      'The diagram could not be rendered.',
    );
    expect(toDiagramError('plain string', 'x').message).toBe('plain string');
  });
});
