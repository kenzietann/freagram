import { tokenizeLine } from './mermaid-language';

/** "text:type" for every non-blank token, for compact assertions. */
function tokens(...lines: string[]): string[][] {
  const state = {
    phase: 'start',
    inDirective: false,
    headerSeen: false,
    depth: 0,
  } as never;
  return lines.map((line) =>
    tokenizeLine(line, state).map(
      (token) => `${token.text}:${token.type ?? 'plain'}`,
    ),
  );
}

describe('Mermaid tokenizer', () => {
  it('marks the diagram header, directions and node shapes', () => {
    const [header, edge] = tokens(
      'flowchart TD',
      '    A[Start here] --> B{Decide}',
    );
    expect(header).toEqual(['flowchart:typeName', 'TD:atom']);
    expect(edge).toEqual([
      'A:variableName',
      '[:bracket',
      'Start:plain',
      'here:plain',
      ']:bracket',
      '-->:operator',
      'B:variableName',
      '{:bracket',
      'Decide:plain',
      '}:bracket',
    ]);
  });

  it('does not treat keywords inside a label as keywords', () => {
    const [, line] = tokens('flowchart TD', 'A[end of the loop] --> B');
    expect(line).not.toContain('end:keyword');
    expect(line).toContain('end:plain');
  });

  it('recognises statement keywords', () => {
    const [, subgraph, end] = tokens(
      'flowchart LR',
      '  subgraph Backend',
      '  end',
    );
    expect(subgraph).toEqual(['subgraph:keyword', 'Backend:variableName']);
    expect(end).toEqual(['end:keyword']);
  });

  it.each([
    ['A --> B', '-->'],
    ['A --- B', '---'],
    ['A ==> B', '==>'],
    ['A -.-> B', '-.->'],
    ['A --o B', '--o'],
    ['A --x B', '--x'],
    ['A <--> B', '<-->'],
    ['A o--o B', 'o--o'],
    ['Alice->>Bob', '->>'],
    ['Alice-->>Bob', '-->>'],
    ['Alice-xBob', '-x'],
    ['Alice-)Bob', '-)'],
    ['Animal <|-- Duck', '<|--'],
    ['Car *-- Wheel', '*--'],
    ['A ..> B', '..>'],
    ['USER ||--o{ ORDER', '||--o{'],
    ['ORDER }o--|| USER', '}o--||'],
    ['A ~~~ B', '~~~'],
    ['ORDER }|..|{ ITEM', '}|..|{'],
    ['A |o--o| B', '|o--o|'],
    ['Shape ..|> Square', '..|>'],
    ['A <<-->> B', '<<-->>'],
  ])('reads the arrow in %j', (line, arrow) => {
    const [, body] = tokens('flowchart TD', line);
    expect(body).toContain(`${arrow}:operator`);
  });

  it('keeps identifiers that merely start with o or x intact', () => {
    const [, body] = tokens('flowchart TD', 'ox --> orders');
    expect(body).toEqual([
      'ox:variableName',
      '-->:operator',
      'orders:variableName',
    ]);
  });

  it('keeps hyphenated keywords together but not arrows', () => {
    const [, axis, edge] = tokens('xychart-beta', 'x-axis [a, b]', 'A-->B');
    expect(axis[0]).toBe('x-axis:keyword');
    expect(edge).toEqual(['A:variableName', '-->:operator', 'B:variableName']);
  });

  it('handles strings, edge labels, numbers and colours', () => {
    const [, a, b, c] = tokens(
      'flowchart TD',
      'A -->|yes, go| B["Quoted label"]',
      'classDef hot fill:#f96,stroke-width:2px',
      'Task :done, t1, 2026-01-05, 5d',
    );
    expect(a).toContain('|yes, go|:string');
    expect(a).toContain('"Quoted label":string');
    expect(b).toContain('#f96:atom');
    expect(b).toContain('classDef:keyword');
    expect(c).toContain('2026-01-05:number');
    expect(c).toContain('done:keyword');
  });

  it('marks comments and single-line directives', () => {
    const [directive, comment, header] = tokens(
      '%%{init: {"theme": "dark"}}%%',
      '  %% a comment --> not an arrow',
      'sequenceDiagram',
    );
    expect(directive).toEqual(['%%{init: {"theme": "dark"}}%%:meta']);
    expect(comment).toEqual(['%% a comment --> not an arrow:comment']);
    expect(header).toEqual(['sequenceDiagram:typeName']);
  });

  it('marks multi-line directives', () => {
    const [open, middle, close, after] = tokens(
      '%%{',
      '  init: { "theme": "forest" }',
      '}%%',
      'pie',
    );
    expect(open).toEqual(['%%{:meta']);
    expect(middle[0]).toMatch(/:meta$/);
    expect(close).toEqual(['}%%:meta']);
    expect(after).toEqual(['pie:typeName']);
  });

  it('marks YAML front matter at the top of the document only', () => {
    const [open, key, close, header, rule] = tokens(
      '---',
      'title: Checkout',
      '---',
      'flowchart TD',
      '--- not front matter',
    );
    expect(open).toEqual(['---:meta']);
    expect(key).toEqual(['title: Checkout:meta']);
    expect(close).toEqual(['---:meta']);
    expect(header[0]).toBe('flowchart:typeName');
    expect(rule[0]).toBe('---:operator');
  });

  it('only highlights the first diagram keyword as the header', () => {
    const [, second] = tokens('flowchart TD', 'graph --> pie');
    expect(second).toEqual([
      'graph:variableName',
      '-->:operator',
      'pie:variableName',
    ]);
  });

  it('never loops on unexpected input', () => {
    expect(() =>
      tokens('@@@ ??? ;;; \\\\ ``` ~ ^', '"unterminated', "'also unterminated"),
    ).not.toThrow();
  });
});
