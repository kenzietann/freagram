import type { ElementRef, VisualAction } from '../model';
import { flowchartAdapter } from './adapter';
import { parseFlowchart } from './parse';

/** For values a test knows to be there. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
}

const node = (id: string): ElementRef => ({ type: 'node', id });
const edge = (id: string): ElementRef => ({ type: 'edge', id });
const group = (id: string): ElementRef => ({ type: 'group', id });

/** Carries out an action on source written as lines; returns the new lines. */
function edit(lines: string[], action: VisualAction): string[] {
  const code = lines.join('\n') + '\n';
  const document = flowchartAdapter.open(code);
  if (!document) throw new Error('The source was not understood');
  const result = document.apply(action);
  if (!result.ok) throw new Error(`Refused: ${result.reason}`);
  // Whatever is written must be readable again.
  expect(parseFlowchart(result.code)?.understood).toBe(true);
  expect(result.code.endsWith('\n')).toBe(true);
  return result.code.slice(0, -1).split('\n');
}

function refuse(lines: string[], action: VisualAction): string {
  const document = flowchartAdapter.open(lines.join('\n') + '\n');
  const result = document?.apply(action);
  if (!result || result.ok) throw new Error('Expected a refusal');
  return result.reason;
}

const setText = (target: ElementRef, text: string): VisualAction => ({
  type: 'setText',
  target,
  text,
});
const setVariant = (target: ElementRef, variant: string): VisualAction => ({
  type: 'setVariant',
  target,
  variant,
});
const remove = (...targets: ElementRef[]): VisualAction => ({
  type: 'delete',
  targets,
});

describe('editing a flowchart', () => {
  describe('the text of a node', () => {
    it('changes the label and nothing else', () => {
      expect(
        edit(
          [
            '%% Checkout, as agreed on Monday',
            'flowchart TD',
            '    %% the happy path',
            '    A[Old label]   -->   B[ Pay ]',
            '',
            '    B --> C',
          ],
          setText(node('A'), 'New label'),
        ),
      ).toEqual([
        '%% Checkout, as agreed on Monday',
        'flowchart TD',
        '    %% the happy path',
        '    A[New label]   -->   B[ Pay ]',
        '',
        '    B --> C',
      ]);
    });

    it('keeps the space inside the brackets, and the quotes', () => {
      expect(
        edit(
          ['flowchart TD', '  A[ Pay ] --> B["Ship"]'],
          setText(node('A'), 'Pay now'),
        ),
      ).toEqual(['flowchart TD', '  A[ Pay now ] --> B["Ship"]']);
      expect(
        edit(
          ['flowchart TD', '  A[ Pay ] --> B["Ship"]'],
          setText(node('B'), 'Send'),
        ),
      ).toEqual(['flowchart TD', '  A[ Pay ] --> B["Send"]']);
    });

    it.each([
      ['Is it (really) done?', '"Is it (really) done?"'],
      ['Say "hi"', '"Say #quot;hi#quot;"'],
      ['two\nlines', '"two<br/>lines"'],
      ['end', '"end"'],
      ['50% | 60%', '"50% | 60%"'],
      ['Größe: 5 m', 'Größe: 5 m'],
      ['Issue #42; today', '"Issue #35;42; today"'],
      ['Issue #42', '"Issue #42"'],
      ['  padded  ', 'padded'],
    ])('writes %j as %s', (text, written) => {
      expect(
        edit(['flowchart TD', '  A[x]'], setText(node('A'), text)),
      ).toEqual(['flowchart TD', `  A[${written}]`]);
    });

    it('gives a node that had only an id a label', () => {
      expect(
        edit(
          ['flowchart TD', '  start --> stop'],
          setText(node('start'), 'Begin here'),
        ),
      ).toEqual(['flowchart TD', '  start[Begin here] --> stop']);
      // In front of whatever else is attached to the id.
      expect(
        edit(
          ['flowchart TD', '  A:::wide --> B'],
          setText(node('A'), 'Wide one'),
        ),
      ).toEqual(['flowchart TD', '  A[Wide one]:::wide --> B']);
    });

    it('changes the label where the node gets it from', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  A[First] --> B',
            '  A{Second} --> C',
            '  A --> D',
          ],
          setText(node('A'), 'Third'),
        ),
      ).toEqual([
        'flowchart TD',
        '  A[First] --> B',
        '  A{Third} --> C',
        '  A --> D',
      ]);
    });

    it('keeps a Markdown label a Markdown label', () => {
      expect(
        edit(
          ['flowchart TD', '  A["`**Bold** move`"]'],
          setText(node('A'), '*Quiet* move'),
        ),
      ).toEqual(['flowchart TD', '  A["`*Quiet* move`"]']);
    });

    it('edits labels in the newer notation', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  A@{ shape: diam, label: "Sure?" } --> B@{ shape: cyl }',
          ],
          setText(node('A'), 'Really sure?'),
        ),
      ).toEqual([
        'flowchart TD',
        '  A@{ shape: diam, label: "Really sure?" } --> B@{ shape: cyl }',
      ]);
      expect(
        edit(
          [
            'flowchart TD',
            '  A@{ shape: diam, label: "Sure?" } --> B@{ shape: cyl }',
          ],
          setText(node('B'), 'Orders'),
        ),
      ).toEqual([
        'flowchart TD',
        '  A@{ shape: diam, label: "Sure?" } --> B@{ shape: cyl, label: "Orders" }',
      ]);
    });

    it('refuses an empty label, and a node that is not there', () => {
      expect(
        refuse(['flowchart TD', '  A[x]'], setText(node('A'), '  ')),
      ).toMatch(/needs some text/);
      expect(
        refuse(['flowchart TD', '  A[x]'], setText(node('Z'), 'y')),
      ).toMatch(/no longer in the diagram/);
    });
  });

  describe('the shape of a node', () => {
    it.each([
      ['rect', 'A[Text]'],
      ['rounded', 'A(Text)'],
      ['stadium', 'A([Text])'],
      ['subroutine', 'A[[Text]]'],
      ['cylinder', 'A[(Text)]'],
      ['circle', 'A((Text))'],
      ['doublecircle', 'A(((Text)))'],
      ['diamond', 'A{Text}'],
      ['hexagon', 'A{{Text}}'],
      ['lean-right', 'A[/Text/]'],
      ['lean-left', 'A[\\Text\\]'],
      ['trapezoid', 'A[/Text\\]'],
      ['trapezoid-alt', 'A[\\Text/]'],
      ['odd', 'A>Text]'],
    ])('makes it a %s', (shape, written) => {
      expect(
        edit(['flowchart TD', '  A(Text) --> B'], setVariant(node('A'), shape)),
      ).toEqual(['flowchart TD', `  ${written} --> B`]);
      // …and back again.
      expect(
        edit(
          ['flowchart TD', `  ${written} --> B`],
          setVariant(node('A'), 'rounded'),
        ),
      ).toEqual(['flowchart TD', '  A(Text) --> B']);
    });

    it('puts text in quotes that the new brackets could misread', () => {
      expect(
        edit(
          ['flowchart TD', '  A[in/out - a/b]'],
          setVariant(node('A'), 'lean-right'),
        ),
      ).toEqual(['flowchart TD', '  A[/"in/out - a/b"/]']);
    });

    it('leaves ordinary punctuation as it was written', () => {
      expect(
        edit(
          ['flowchart TD', '  A[Is it done, really?] --> B'],
          setVariant(node('A'), 'diamond'),
        ),
      ).toEqual(['flowchart TD', '  A{Is it done, really?} --> B']);
      expect(
        edit(
          ['flowchart TD', '  A["Is it done?"] --> B'],
          setVariant(node('A'), 'hexagon'),
        ),
      ).toEqual(['flowchart TD', '  A{{"Is it done?"}} --> B']);
    });

    it('gives a node that had only an id brackets around its name', () => {
      expect(
        edit(
          ['flowchart TD', '  ok --> done'],
          setVariant(node('ok'), 'diamond'),
        ),
      ).toEqual(['flowchart TD', '  ok{ok} --> done']);
    });

    it('changes the shape in the newer notation', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  A@{ shape: rect, label: "x" } --> B@{ label: "y" }',
          ],
          setVariant(node('A'), 'diamond'),
        ),
      ).toEqual([
        'flowchart TD',
        '  A@{ shape: diam, label: "x" } --> B@{ label: "y" }',
      ]);
      expect(
        edit(
          [
            'flowchart TD',
            '  A@{ shape: rect, label: "x" } --> B@{ label: "y" }',
          ],
          setVariant(node('B'), 'cylinder'),
        ),
      ).toEqual([
        'flowchart TD',
        '  A@{ shape: rect, label: "x" } --> B@{ shape: cyl, label: "y" }',
      ]);
    });
  });

  describe('adding a node', () => {
    const add = (lines: string[], from?: string) => {
      const document = flowchartAdapter.open(lines.join('\n') + '\n');
      const result = must(document).apply({
        type: 'add',
        ...(from && { from: node(from) }),
      });
      if (!result.ok) throw new Error(result.reason);
      return {
        lines: result.code.slice(0, -1).split('\n'),
        select: result.select,
        editText: result.editText,
      };
    };

    it('adds it at the end, ready to be named', () => {
      const result = add(['flowchart TD', '    A[Start] --> B[Stop]']);
      expect(result.lines).toEqual([
        'flowchart TD',
        '    A[Start] --> B[Stop]',
        '    C[New node]',
      ]);
      expect(result.select).toEqual([node('C')]);
      expect(result.editText).toEqual(node('C'));
    });

    it('adds the first node of an empty flowchart', () => {
      expect(add(['flowchart TD']).lines).toEqual([
        'flowchart TD',
        '    n1[New node]',
      ]);
    });

    it('connects it from the node it was added from', () => {
      expect(add(['graph LR', '  A --> B'], 'B').lines).toEqual([
        'graph LR',
        '  A --> B',
        '  B --> C[New node]',
      ]);
    });

    it.each([
      [['A', 'B', 'D'], 'E'],
      [['step1', 'step2'], 'step3'],
      [['login', 'n1', 'n2'], 'n3'],
      [['login', 'logout'], 'n1'],
      [['Y', 'Z'], 'n1'],
    ])('names it after the ids there are: %j → %s', (ids, id) => {
      const { select } = add(['flowchart TD', `  ${ids.join(' --> ')}`]);
      expect(select).toEqual([node(id)]);
    });

    it('keeps styling at the bottom, and indents like the rest', () => {
      expect(
        add(
          [
            'flowchart TD',
            '\tA --> B',
            '\tsubgraph one',
            '\t\tB',
            '\tend',
            '',
            '\tclassDef wide stroke-width:4px',
            '\tlinkStyle 0 stroke:#f00',
          ],
          'A',
        ).lines,
      ).toEqual([
        'flowchart TD',
        '\tA --> B',
        '\tsubgraph one',
        '\t\tB',
        '\tend',
        '\tA --> C[New node]',
        '',
        '\tclassDef wide stroke-width:4px',
        '\tlinkStyle 0 stroke:#f00',
      ]);
    });

    it('keeps Windows line endings', () => {
      const document = flowchartAdapter.open('flowchart TD\r\n  A --> B\r\n');
      const result = must(document).apply({ type: 'add' });
      expect(result.ok && result.code).toBe(
        'flowchart TD\r\n  A --> B\r\n  C[New node]\r\n',
      );
    });
  });

  describe('connecting', () => {
    const connect = (lines: string[], from: ElementRef, to: ElementRef) => {
      const document = flowchartAdapter.open(lines.join('\n') + '\n');
      const result = must(document).apply({ type: 'connect', from, to });
      if (!result.ok) throw new Error(result.reason);
      return {
        lines: result.code.slice(0, -1).split('\n'),
        select: result.select,
      };
    };

    it('adds an edge, and selects it', () => {
      const result = connect(
        ['flowchart TD', '  A --> B', '  C'],
        node('B'),
        node('C'),
      );
      expect(result.lines).toEqual([
        'flowchart TD',
        '  A --> B',
        '  C',
        '  B --> C',
      ]);
      expect(result.select).toEqual([edge('L_B_C_0')]);
    });

    it('knows the id Mermaid gives a second edge between the same nodes', () => {
      const result = connect(
        ['flowchart TD', '  A --> B'],
        node('A'),
        node('B'),
      );
      expect(result.select).toEqual([edge('L_A_B_2')]);
      const document = flowchartAdapter.open(result.lines.join('\n') + '\n');
      expect(document?.elements.map((element) => element.ref.id)).toContain(
        'L_A_B_2',
      );
    });

    it('connects a node to itself, and to a group', () => {
      expect(
        connect(['flowchart TD', '  A'], node('A'), node('A')).lines,
      ).toEqual(['flowchart TD', '  A', '  A --> A']);
      expect(
        connect(
          ['flowchart TD', '  subgraph box [Box]', '    B', '  end', '  A'],
          node('A'),
          group('box'),
        ).lines,
      ).toEqual([
        'flowchart TD',
        '  subgraph box [Box]',
        '    B',
        '  end',
        '  A',
        '  A --> box',
      ]);
    });
  });

  describe('the text of an edge', () => {
    it.each([
      ['A --> B', 'yes', 'A -->|yes| B'],
      ['A -->|no| B', 'yes', 'A -->|yes| B'],
      ['A -->|"no"| B', 'yes', 'A -->|"yes"| B'],
      ['A -->|no| B', '', 'A --> B'],
      ['A -- no --> B', 'yes', 'A -- yes --> B'],
      ['A -- no --> B', 'yes, or no?', 'A -- yes, or no? --> B'],
      ['A -- no --> B', 'yes (or no)', 'A -->|"yes (or no)"| B'],
      ['A -- no --> B', 'a--b', 'A -->|a--b| B'],
      ['A -- no --> B', '', 'A --> B'],
      ['A -. no .-> B', '', 'A -.-> B'],
      ['A == no ==> B', '', 'A ==> B'],
      ['A <-- no --> B', '', 'A <--> B'],
      ['A -.-> B', 'maybe', 'A -.->|maybe| B'],
      ['A e1@--> B', 'named', 'A e1@-->|named| B'],
      ['A --> B', 'if x > 5', 'A -->|"if x > 5"| B'],
    ])('%s with %j is %s', (before, text, after) => {
      const key = before.includes('e1@') ? 'e1' : 'L_A_B_0';
      expect(
        edit(['flowchart TD', `  ${before}`], setText(edge(key), text)),
      ).toEqual(['flowchart TD', `  ${after}`]);
    });

    it('labels one edge of several drawn with one arrow', () => {
      expect(
        edit(
          ['flowchart TD', '    A[One] & B --> C[Three] --> D'],
          setText(edge('L_B_C_0'), 'slow'),
        ),
      ).toEqual([
        'flowchart TD',
        '    A[One] --> C[Three]',
        '    B -->|slow| C',
        '    C --> D',
      ]);
    });
  });

  describe('the style of an edge', () => {
    it.each([
      ['A --> B', 'dotted', 'A -.-> B'],
      ['A --> B', 'thick', 'A ==> B'],
      ['A ==> B', 'line', 'A --- B'],
      ['A -->|yes| B', 'dotted', 'A -.->|yes| B'],
      ['A -- yes --> B', 'thick', 'A ==>|yes| B'],
      ['A <-.-> B', 'arrow', 'A --> B'],
    ])('%s as %s is %s', (before, style, after) => {
      expect(
        edit(
          ['flowchart TD', `  ${before}`],
          setVariant(edge('L_A_B_0'), style),
        ),
      ).toEqual(['flowchart TD', `  ${after}`]);
    });
  });

  describe('deleting', () => {
    it('takes an edge out of a chain and keeps the nodes', () => {
      expect(
        edit(['flowchart TD', '  A --> B --> C'], remove(edge('L_A_B_0'))),
      ).toEqual(['flowchart TD', '  A', '  B --> C']);
      expect(
        edit(['flowchart TD', '  A --> B --> C'], remove(edge('L_B_C_0'))),
      ).toEqual(['flowchart TD', '  A --> B', '  C']);
      expect(
        edit(
          ['flowchart TD', '  A[Start] --> B[Stop]'],
          remove(edge('L_A_B_0')),
        ),
      ).toEqual(['flowchart TD', '  A[Start]', '  B[Stop]']);
    });

    it('does not leave a bare id behind for a node that is written elsewhere', () => {
      expect(
        edit(
          ['flowchart TD', '  A[Start] --> B', '  A --> B', '  B --> C'],
          remove(edge('L_A_B_2')),
        ),
      ).toEqual(['flowchart TD', '  A[Start] --> B', '  B --> C']);
    });

    it('takes a node out, with its edges', () => {
      expect(
        edit(['flowchart TD', '  A --> B --> C'], remove(node('B'))),
      ).toEqual(['flowchart TD', '  A', '  C']);
      expect(
        edit(
          ['flowchart TD', '  A --> B', '  B --> C', '  C --> A'],
          remove(node('B')),
        ),
      ).toEqual(['flowchart TD', '  C --> A']);
      expect(
        edit(
          [
            'flowchart TD',
            '  A[Start] --> B{OK?} -->|yes| C[Done] --> D',
            '  B -->|no| A',
          ],
          remove(node('B')),
        ),
      ).toEqual(['flowchart TD', '  A[Start]', '  C[Done] --> D']);
    });

    it('takes a node out of a bundle', () => {
      expect(
        edit(['flowchart TD', '  A & B & C --> D'], remove(node('B'))),
      ).toEqual(['flowchart TD', '  A & C --> D']);
      expect(
        edit(['flowchart TD', '  A --> B & C'], remove(node('C'))),
      ).toEqual(['flowchart TD', '  A --> B']);
    });

    it('takes one edge out of a bundle', () => {
      expect(
        edit(
          ['flowchart TD', '  A[One] & B --> C & D'],
          remove(edge('L_A_D_0')),
        ),
      ).toEqual(['flowchart TD', '  A[One] --> C', '  B --> C', '  B --> D']);
      expect(
        edit(['flowchart TD', '  A & B --> C'], remove(edge('L_A_C_0'))),
      ).toEqual(['flowchart TD', '  A', '  B --> C']);
    });

    it('keeps the rest of a chain, written as it was', () => {
      expect(
        edit(
          ['flowchart TD', '  A-->B  ==>|then|  C --o D;'],
          remove(edge('L_A_B_0')),
        ),
      ).toEqual(['flowchart TD', '  A', '  B  ==>|then|  C --o D;']);
    });

    it('removes the whole line when nothing is left of it, and no other', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  A --> B',
            '  B --> C;',
            '  %% keep me',
            '',
            '  A --> C',
          ],
          remove(edge('L_B_C_0')),
        ),
      ).toEqual(['flowchart TD', '  A --> B', '  %% keep me', '', '  A --> C']);
    });

    it('removes a group that is left with nothing in it', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  A --> B',
            '  subgraph one [Only B]',
            '    B',
            '  end',
            '  subgraph two [B again, and C]',
            '    B --> C',
            '  end',
          ],
          remove(node('B')),
        ),
      ).toEqual([
        'flowchart TD',
        '  A',
        '  subgraph two [B again, and C]',
        '    C',
        '  end',
      ]);
    });

    it('keeps a node in its subgraph when its edge goes', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  subgraph one',
            '    A --> B',
            '  end',
            '  A --> C',
          ],
          remove(edge('L_A_B_0')),
        ),
      ).toEqual([
        'flowchart TD',
        '  subgraph one',
        '    A',
        '    B',
        '  end',
        '  A --> C',
      ]);
    });

    it('removes what named a deleted node', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '  A --> B --> C',
            '  style B fill:#f96',
            '  class A,B,C wide',
            '  class B tall',
            '  click B href "https://example.com"',
            '  classDef wide stroke-width:4px',
          ],
          remove(node('B')),
        ),
      ).toEqual([
        'flowchart TD',
        '  A',
        '  C',
        '  class A,C wide',
        '  classDef wide stroke-width:4px',
      ]);
    });

    it('keeps `linkStyle` pointing at the edges it pointed at', () => {
      const lines = [
        'flowchart TD',
        '  A --> B',
        '  B --> C',
        '  C --> D',
        '  linkStyle 0,2 stroke:#f00',
        '  linkStyle 1 stroke:#0f0',
        '  linkStyle default stroke-width:2px',
      ];
      expect(edit(lines, remove(edge('L_B_C_0')))).toEqual([
        'flowchart TD',
        '  A --> B',
        '  C --> D',
        '  linkStyle 0,1 stroke:#f00',
        '  linkStyle default stroke-width:2px',
      ]);
      expect(edit(lines, remove(edge('L_A_B_0')))).toEqual([
        'flowchart TD',
        '  A',
        '  B --> C',
        '  C --> D',
        '  linkStyle 1 stroke:#f00',
        '  linkStyle 0 stroke:#0f0',
        '  linkStyle default stroke-width:2px',
      ]);
    });

    it('deletes several things at once', () => {
      expect(
        edit(
          ['flowchart TD', '  A --> B --> C --> D', '  A --> D'],
          remove(node('B'), edge('L_A_D_0')),
        ),
      ).toEqual(['flowchart TD', '  A', '  C --> D']);
    });

    it('deletes the last line of a source that does not end with a line break', () => {
      const document = flowchartAdapter.open(
        'flowchart TD\n  A --> B\n  B --> C',
      );
      const result = must(document).apply(remove(edge('L_B_C_0')));
      expect(result.ok && result.code).toBe('flowchart TD\n  A --> B\n  C');
      const again = flowchartAdapter.open('flowchart TD\n  A --> B\n  A --> B');
      const gone = must(again).apply(remove(edge('L_A_B_2')));
      expect(gone.ok && gone.code).toBe('flowchart TD\n  A --> B');
    });

    it('deletes a group with everything in it', () => {
      expect(
        edit(
          [
            'flowchart TD',
            '    A[Start] --> B',
            '    subgraph box [Checks]',
            '        direction LR',
            '        B --> C',
            '        subgraph inner',
            '            D',
            '        end',
            '    end',
            '    C --> E[Done]',
            '    D --> E',
          ],
          remove(group('box')),
        ),
      ).toEqual(['flowchart TD', '    A[Start]', '    E[Done]']);
    });

    it('does nothing when there is nothing to delete', () => {
      const lines = ['flowchart TD', '  A --> B'];
      expect(edit(lines, remove())).toEqual(lines);
      expect(edit(lines, remove(node('nope'), edge('L_X_Y_0')))).toEqual(lines);
    });
  });

  describe('groups', () => {
    const run = (lines: string[], action: VisualAction) => {
      const document = flowchartAdapter.open(lines.join('\n') + '\n');
      const result = must(document).apply(action);
      if (!result.ok) throw new Error(result.reason);
      return {
        lines: result.code.slice(0, -1).split('\n'),
        select: result.select,
      };
    };

    it('puts nodes into a new group, ready to be named', () => {
      const result = run(
        [
          'flowchart TD',
          '    A --> B --> C',
          '    classDef wide stroke-width:4px',
        ],
        { type: 'group', targets: [node('B'), node('C')] },
      );
      expect(result.lines).toEqual([
        'flowchart TD',
        '    A --> B --> C',
        '    subgraph group1 [Group]',
        '        B',
        '        C',
        '    end',
        '    classDef wide stroke-width:4px',
      ]);
      expect(result.select).toEqual([group('group1')]);
      const model = parseFlowchart(result.lines.join('\n') + '\n');
      expect(model?.subgraphs[0].members).toEqual(['B', 'C']);
    });

    it('groups nodes of one group inside that group', () => {
      const result = run(
        [
          'flowchart TD',
          '  subgraph outer [Outer]',
          '    A --> B --> C',
          '  end',
          '  subgraph group1 [Taken]',
          '    D',
          '  end',
        ],
        { type: 'group', targets: [node('A'), node('B')] },
      );
      expect(result.lines).toEqual([
        'flowchart TD',
        '  subgraph outer [Outer]',
        '    A --> B --> C',
        '    subgraph group2 [Group]',
        '      A',
        '      B',
        '    end',
        '  end',
        '  subgraph group1 [Taken]',
        '    D',
        '  end',
      ]);
      const model = parseFlowchart(result.lines.join('\n') + '\n');
      const made = model?.subgraphs.find(
        (subgraph) => subgraph.id === 'group2',
      );
      expect(made?.members).toEqual(['A', 'B']);
      expect(model?.subgraphs[made?.parent ?? -1].id).toBe('outer');
      expect(model?.nodes.get('C')?.group).toBe(0);
    });

    it('refuses nodes from different groups, saying why', () => {
      expect(
        refuse(['flowchart TD', '  subgraph one', '    A', '  end', '  B'], {
          type: 'group',
          targets: [node('A'), node('B')],
        }),
      ).toMatch(/different groups/);
      expect(
        refuse(['flowchart TD', '  A --> B'], {
          type: 'group',
          targets: [edge('L_A_B_0')],
        }),
      ).toMatch(/Only nodes/);
    });

    it('dissolves a group and moves what was inside back out', () => {
      expect(
        run(
          [
            'flowchart TD',
            '    A[Start] --> B',
            '    subgraph box [Checks]',
            '        direction LR',
            '        %% the checks',
            '        B --> C[Check]',
            '        A',
            '',
            '        subgraph inner [Deeper]',
            '            D[Deep]',
            '        end',
            '    end',
            '    C --> D',
          ],
          { type: 'ungroup', target: group('box') },
        ).lines,
      ).toEqual([
        'flowchart TD',
        '    A[Start] --> B',
        '    %% the checks',
        '    B --> C[Check]',
        '',
        '    subgraph inner [Deeper]',
        '        D[Deep]',
        '    end',
        '    C --> D',
      ]);
    });

    it('keeps a line that is the only place a node is written', () => {
      expect(
        run(
          ['flowchart TD', '  subgraph one', '    A', '    B[Bee]', '  end'],
          { type: 'ungroup', target: group('one') },
        ).lines,
      ).toEqual(['flowchart TD', '  A', '  B[Bee]']);
    });

    it('leaves what was in the group selected', () => {
      const result = run(
        [
          'flowchart TD',
          '  A --> B',
          '  subgraph one',
          '    B --> C',
          '    subgraph two',
          '      D',
          '    end',
          '  end',
        ],
        { type: 'ungroup', target: group('one') },
      );
      // (D belongs to the group inside, which stays as it is.)
      expect(result.select).toEqual([node('B'), node('C')]);
    });

    it.each([
      ['subgraph one [Old title]', 'one', 'subgraph one [New title]', 'one'],
      ['subgraph one["Old title"]', 'one', 'subgraph one["New title"]', 'one'],
      ['subgraph one', 'one', 'subgraph one [New title]', 'one'],
      [
        'subgraph Old title',
        'subGraph0',
        'subgraph group1 [New title]',
        'group1',
      ],
      [
        'subgraph "Old title"',
        'subGraph0',
        'subgraph group1 [New title]',
        'group1',
      ],
      ['subgraph', 'subGraph0', 'subgraph group1 [New title]', 'group1'],
    ])('renames %j', (before, id, after, newId) => {
      const result = run(
        ['flowchart TD', `  ${before}`, '    A --> B', '  end', '  B --> C'],
        setText(group(id), 'New title'),
      );
      expect(result.lines).toEqual([
        'flowchart TD',
        `  ${after}`,
        '    A --> B',
        '  end',
        '  B --> C',
      ]);
      expect(result.select).toEqual([group(newId)]);
    });

    it('writes a title that needs quotes in quotes', () => {
      expect(
        run(
          ['flowchart TD', '  subgraph one [Old]', '    A', '  end'],
          setText(group('one'), 'Checks (all of them)'),
        ).lines[1],
      ).toBe('  subgraph one ["Checks (all of them)"]');
    });
  });

  describe('what the document says about itself', () => {
    it('lists nodes, edges and groups with what can be done to them', () => {
      const document = flowchartAdapter.open(
        [
          'flowchart TD',
          '  A[Start] --> B{OK?}',
          '  B -.->|no| A',
          '  subgraph box [The box]',
          '    C@{ shape: bow-rect, label: "Odd one" }',
          '  end',
          '  B --> box',
          '',
        ].join('\n'),
      );
      expect(
        document?.elements.map((element) => ({
          ref: `${element.ref.type}:${element.ref.id}`,
          name: element.name,
          text: element.text,
          variant: element.variant,
        })),
      ).toEqual([
        { ref: 'node:A', name: 'Node “Start”', text: 'Start', variant: 'rect' },
        { ref: 'node:B', name: 'Node “OK?”', text: 'OK?', variant: 'diamond' },
        // A shape there is no name for here: none of the offered ones is "it".
        {
          ref: 'node:C',
          name: 'Node “Odd one”',
          text: 'Odd one',
          variant: null,
        },
        {
          ref: 'edge:L_A_B_0',
          name: 'Edge from “Start” to “OK?”',
          text: '',
          variant: 'arrow',
        },
        {
          ref: 'edge:L_B_A_0',
          name: 'Edge “no” from “OK?” to “Start”',
          text: 'no',
          variant: 'dotted',
        },
        {
          ref: 'edge:L_B_box_0',
          name: 'Edge from “OK?” to “The box”',
          text: '',
          variant: 'arrow',
        },
        {
          ref: 'group:box',
          name: 'Group “The box”',
          text: 'The box',
          variant: null,
        },
      ]);
      const edgeToGroup = document?.elements.find(
        (element) => element.ref.id === 'L_B_box_0',
      );
      expect(edgeToGroup?.to).toEqual(group('box'));
      expect(document?.supportsGroups).toBe(true);
      expect(document?.addLabel).toBe('node');
    });

    it('says where each thing is written', () => {
      const code = 'flowchart TD\n  A[Start] -->|go| B\n';
      const document = flowchartAdapter.open(code);
      const written = (id: string) => {
        const source = document?.elements.find(
          (element) => element.ref.id === id,
        )?.source;
        return source ? code.slice(source.from, source.to) : null;
      };
      expect(written('A')).toBe('A[Start]');
      expect(written('B')).toBe('B');
      expect(written('L_A_B_0')).toBe('-->|go|');
    });

    it('is not offered for source it does not fully understand', () => {
      expect(
        flowchartAdapter.open('flowchart TD\n  A[unclosed --> B\n'),
      ).toBeNull();
      expect(
        flowchartAdapter.open('sequenceDiagram\n  A->>B: hi\n'),
      ).toBeNull();
      expect(flowchartAdapter.open('')).toBeNull();
    });

    it('answers "no" rather than failing for an action that makes no sense', () => {
      const document = flowchartAdapter.open('flowchart TD\n  A --> B\n');
      for (const action of [
        setVariant(node('A'), 'no-such-shape'),
        setVariant(edge('L_A_B_0'), 'zigzag'),
        setText({ type: 'message', id: '0' }, 'x'),
        { type: 'ungroup', target: node('A') } as VisualAction,
        {
          type: 'connect',
          from: edge('L_A_B_0'),
          to: node('A'),
        } as VisualAction,
      ]) {
        expect(document?.apply(action)).toEqual({
          ok: false,
          reason: expect.any(String),
        });
      }
    });
  });
});
