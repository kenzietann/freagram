import { type ChainStatement, type FlowModel, parseFlowchart } from './parse';

function read(code: string): FlowModel {
  const model = parseFlowchart(code);
  if (!model) throw new Error('not a flowchart');
  return model;
}

/** What is written at a place in the source; fails if there is no place. */
const at = (
  model: FlowModel,
  range: { from: number; to: number } | null | undefined,
) => {
  if (!range) throw new Error('nothing there');
  return model.code.slice(range.from, range.to);
};
/** For values a test knows to be there. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
}

const nodeIds = (model: FlowModel) => [...model.nodes.keys()];
const edgeKeys = (model: FlowModel) => model.edges.map((edge) => edge.key);
const chain = (model: FlowModel, index = 0) =>
  model.statements.filter(
    (statement): statement is ChainStatement => statement.type === 'chain',
  )[index];

describe('parseFlowchart', () => {
  it('is null for anything that is not a flowchart', () => {
    expect(parseFlowchart('sequenceDiagram\n  A->>B: hi\n')).toBeNull();
    expect(parseFlowchart('')).toBeNull();
    expect(parseFlowchart('just some text')).toBeNull();
  });

  it.each([
    'flowchart TD\n  A --> B\n',
    'graph LR\n  A --> B\n',
    'flowchart-elk RL\n  A --> B\n',
    'flowchart\n  A --> B\n',
    'graph TD; A --> B; ',
    '---\ntitle: Demo\n---\n%%{init: {"theme": "forest"}}%%\n%% a comment\nflowchart TD\n  A --> B\n',
    'flowchart TD\r\n  A --> B\r\n',
  ])('reads the header of %j', (code) => {
    const model = read(code);
    expect(model.understood).toBe(true);
    expect(at(model, model.header)).toMatch(
      /^(flowchart(-elk)?|graph)( \w\w)?$/,
    );
    expect(nodeIds(model)).toEqual(['A', 'B']);
    expect(edgeKeys(model)).toEqual(['L_A_B_0']);
  });

  describe('nodes', () => {
    it.each([
      ['A[Text]', 'rect'],
      ['A(Text)', 'rounded'],
      ['A([Text])', 'stadium'],
      ['A[[Text]]', 'subroutine'],
      ['A[(Text)]', 'cylinder'],
      ['A((Text))', 'circle'],
      ['A(((Text)))', 'doublecircle'],
      ['A{Text}', 'diamond'],
      ['A{{Text}}', 'hexagon'],
      ['A[/Text/]', 'lean-right'],
      ['A[\\Text\\]', 'lean-left'],
      ['A[/Text\\]', 'trapezoid'],
      ['A[\\Text/]', 'trapezoid-alt'],
      ['A>Text]', 'odd'],
      ['A(-Text-)', 'ellipse'],
    ])('knows the shape of %s', (source, shape) => {
      const model = read(`flowchart TD\n  ${source}\n`);
      expect(model.understood).toBe(true);
      const node = model.nodes.get('A');
      expect(node).toMatchObject({ id: 'A', text: 'Text', shape });
      const token = node?.tokens[0];
      expect(at(model, token?.range)).toBe(source);
      expect(at(model, token?.shape?.label.range)).toBe('Text');
      expect(
        at(model, token?.shape?.open) + 'Text' + at(model, token?.shape?.close),
      ).toBe(source.slice(1));
    });

    it('reads labels in quotes, with entity codes and line breaks', () => {
      const model = read(
        'flowchart TD\n  A["Say #quot;hi#quot;<br/>twice (really)"] --> B[ padded ]\n',
      );
      const a = must(model.nodes.get('A'));
      expect(a.text).toBe('Say "hi"\ntwice (really)');
      expect(a.tokens[0].shape?.label).toMatchObject({ quoted: true });
      expect(at(model, a.tokens[0].shape?.label.range)).toBe(
        '"Say #quot;hi#quot;<br/>twice (really)"',
      );
      // The space inside the brackets is not part of the label.
      const b = must(model.nodes.get('B'));
      expect(b.text).toBe('padded');
      expect(at(model, b.tokens[0].shape?.label.range)).toBe('padded');
    });

    it('reads Markdown labels without their wrapping', () => {
      const model = read('flowchart TD\n  A["`**Bold** move`"]\n');
      expect(model.nodes.get('A')).toMatchObject({ text: '**Bold** move' });
      expect(model.nodes.get('A')?.tokens[0].shape?.label.markdown).toBe(true);
    });

    it('takes the id for the text of a node that has no label', () => {
      const model = read('flowchart TD\n  start --> finish\n');
      expect(model.nodes.get('start')).toMatchObject({
        text: 'start',
        shape: 'rect',
        defining: null,
      });
    });

    it('lets the last place that gives a label or shape decide', () => {
      const model = read(
        'flowchart TD\n  A[First] --> B\n  A{Second} --> C\n  A --> D\n',
      );
      const node = must(model.nodes.get('A'));
      expect(node).toMatchObject({ text: 'Second', shape: 'diamond' });
      expect(node.tokens).toHaveLength(3);
      expect(node.defining).toBe(node.tokens[1]);
    });

    it('reads ids the way Mermaid does', () => {
      const model = read(
        'flowchart TD\n  my-node --> node_2 --> 3rd.one --> Größe --> a&b --> 日本\n',
      );
      expect(model.understood).toBe(true);
      expect(nodeIds(model)).toEqual([
        'my-node',
        'node_2',
        '3rd.one',
        'Größe',
        'a&b',
        '日本',
      ]);
    });

    it('reads classes and the newer shape notation', () => {
      const model = read(
        'flowchart TD\n  A[One]:::wide --> B:::tall\n  C@{ shape: diam, label: "Sure?" } --> D@{ shape: bow-rect }\n',
      );
      expect(model.understood).toBe(true);
      const a = must(model.nodes.get('A')).tokens[0];
      expect(at(model, a.classRange)).toBe(':::wide');
      expect(at(model, a.range)).toBe('A[One]:::wide');
      const c = must(model.nodes.get('C'));
      expect(c).toMatchObject({ text: 'Sure?', shape: 'diamond' });
      expect(at(model, c.tokens[0].data?.shape?.range)).toBe('diam');
      expect(at(model, c.tokens[0].data?.label?.range)).toBe('"Sure?"');
      // A shape this editor has no name for is still a shape.
      expect(model.nodes.get('D')).toMatchObject({ text: 'D', shape: 'other' });
    });
  });

  describe('edges', () => {
    it.each([
      ['-->', 'normal', '-->'],
      ['---', 'normal', '---'],
      ['--->', 'normal', '--->'],
      ['--o', 'normal', '--o'],
      ['--x', 'normal', '--x'],
      ['<-->', 'normal', '<-->'],
      ['o--o', 'normal', 'o--o'],
      ['==>', 'thick', '==>'],
      ['===', 'thick', '==='],
      ['-.->', 'dotted', '-.->'],
      ['-.-', 'dotted', '-.-'],
      ['-..->', 'dotted', '-..->'],
      ['~~~', 'invisible', '~~~'],
    ])('reads %s', (arrow, kind, plain) => {
      const model = read(`flowchart TD\n  A ${arrow} B\n`);
      expect(model.understood).toBe(true);
      const link = chain(model).links[0];
      expect(link).toMatchObject({ kind, plain, label: null });
      expect(at(model, link.range)).toBe(arrow);
      expect(model.edges).toEqual([
        expect.objectContaining({ key: 'L_A_B_0', from: 'A', to: 'B' }),
      ]);
    });

    it.each([
      ['-->|yes|', 'pipe', 'yes', '-->'],
      ['--> |yes|', 'pipe', 'yes', '-->'],
      ['-->|"yes, #quot;sure#quot;"|', 'pipe', 'yes, "sure"', '-->'],
      ['-- yes -->', 'inline', 'yes', '-->'],
      ['-- yes ---', 'inline', 'yes', '---'],
      ['== yes ==>', 'inline', 'yes', '==>'],
      ['-. yes .->', 'inline', 'yes', '-.->'],
      ['<-- yes -->', 'inline', 'yes', '<-->'],
      ['-.->|maybe|', 'pipe', 'maybe', '-.->'],
    ])('reads the label of %s', (arrow, form, text, plain) => {
      const model = read(`flowchart TD\n  A ${arrow} B\n`);
      expect(model.understood).toBe(true);
      const link = chain(model).links[0];
      expect(link.label).toMatchObject({ form, text });
      expect(link.plain).toBe(plain);
      expect(at(model, link.range)).toBe(arrow);
    });

    it('reads chains, in the order Mermaid draws their edges', () => {
      const model = read('flowchart TD\n  A --> B -->|then| C --> A\n');
      expect(edgeKeys(model)).toEqual(['L_A_B_0', 'L_B_C_0', 'L_C_A_0']);
      expect(model.edges.map((edge) => edge.link)).toEqual([0, 1, 2]);
      expect(
        chain(model).groups.map((group) => at(model, group.range)),
      ).toEqual(['A', 'B', 'C', 'A']);
    });

    it('reads `&` as every node on one side to every node on the other', () => {
      const model = read('flowchart TD\n  A & B --> C & D\n');
      expect(edgeKeys(model)).toEqual([
        'L_A_C_0',
        'L_A_D_0',
        'L_B_C_0',
        'L_B_D_0',
      ]);
      expect(model.edges.every((edge) => edge.shared)).toBe(true);
      expect(at(model, chain(model).groups[0].range)).toBe('A & B');
    });

    it('numbers several edges between the same two nodes as Mermaid does', () => {
      const model = read(
        'flowchart TD\n  A --> B\n  A --> B\n  A -->|third| B\n  B --> A\n',
      );
      // Not 0, 1, 2: Mermaid counts 0, then 2, 3…
      expect(edgeKeys(model)).toEqual([
        'L_A_B_0',
        'L_A_B_2',
        'L_A_B_3',
        'L_B_A_0',
      ]);
      expect(model.edges.map((edge) => edge.index)).toEqual([0, 1, 2, 3]);
    });

    it('uses an id given to an edge in the source', () => {
      const model = read('flowchart TD\n  A e1@--> B\n  A e2@==>|x| C\n');
      expect(model.understood).toBe(true);
      expect(edgeKeys(model)).toEqual(['e1', 'e2']);
      expect(chain(model).links[0]).toMatchObject({ id: 'e1', plain: '-->' });
      expect(at(model, chain(model).links[0].range)).toBe('e1@-->');
    });

    it('lets a statement run on over the line break after an arrow', () => {
      const model = read('flowchart TD\n  A -->\n  B\n  --> C\n  D\n');
      expect(model.understood).toBe(true);
      expect(edgeKeys(model)).toEqual(['L_A_B_0', 'L_B_C_0']);
      expect(nodeIds(model)).toEqual(['A', 'B', 'C', 'D']);
    });
  });

  describe('statements', () => {
    it('knows where each one is, without the space or semicolon behind it', () => {
      const model = read(
        'flowchart TD\n    A[One] --> B   \n  B --> C; C --> D;\n',
      );
      expect(model.understood).toBe(true);
      expect(
        model.statements.map((statement) => at(model, statement.range)),
      ).toEqual(['A[One] --> B', 'B --> C', 'C --> D']);
    });

    it('skips comments and directives between statements', () => {
      const model = read(
        'flowchart TD\n  %% nodes\n  A --> B\n\n  %%{ init: {} }%%\n  %% more\n  B --> C\n',
      );
      expect(model.understood).toBe(true);
      expect(model.statements).toHaveLength(2);
    });

    it('reads the statements that name nodes and edges', () => {
      const model = read(
        [
          'flowchart TD',
          '  A --> B --> C',
          '  classDef wide stroke-width:4px',
          '  class A,B wide',
          '  style C fill:#f96,stroke:#333',
          '  click A href "https://example.com" "Open"',
          '  linkStyle 0,1 stroke:#f00',
          '  linkStyle default stroke:#333',
          '  accTitle: A title',
          '  accDescr {',
          '    Several lines;',
          '    of description',
          '  }',
          '',
        ].join('\n'),
      );
      expect(model.understood).toBe(true);
      expect(
        model.statements.map((statement) =>
          statement.type === 'nodes'
            ? `${statement.keyword}: ${statement.ids.map((id) => id.id)}`
            : statement.type === 'linkStyle'
              ? `linkStyle: ${statement.indices.map((entry) => entry.index)}`
              : statement.type === 'plain'
                ? statement.keyword
                : statement.type,
        ),
      ).toEqual([
        'chain',
        'classDef',
        'class: A,B',
        'style: C',
        'click: A',
        'linkStyle: 0,1',
        'linkStyle: ',
        'accTitle',
        'accDescr',
      ]);
      // Styling a node does not make it one.
      expect(nodeIds(model)).toEqual(['A', 'B', 'C']);
    });

    it('says so when it meets something it does not understand', () => {
      for (const line of [
        'A[unclosed --> B',
        'A --> B[|field:x|text]',
        'A -- no end of the arrow',
        'A --> B extra words',
        'A --> B %% not a comment, to Mermaid',
        'A,B --> C',
        '"quoted" --> B',
      ]) {
        const model = read(`flowchart TD\n  X --> Y\n  ${line}\n  Y --> Z\n`);
        expect(model.understood).toBe(false);
        // What it did understand is still right.
        expect(edgeKeys(model)).toEqual(
          expect.arrayContaining(['L_X_Y_0', 'L_Y_Z_0']),
        );
      }
    });
  });

  describe('subgraphs', () => {
    it.each([
      ['subgraph one [Group one]', 'one', 'Group one', 'bracket'],
      [
        'subgraph one["Group #quot;one#quot;"]',
        'one',
        'Group "one"',
        'bracket',
      ],
      ['subgraph one', 'one', 'one', 'bare'],
      ['subgraph Group one', 'subGraph0', 'Group one', 'bare'],
      ['subgraph "Group one"', 'subGraph0', 'Group one', 'quoted'],
      ['subgraph "One"', 'One', 'One', 'quoted'],
      ['subgraph', 'subGraph0', '', 'none'],
    ])('reads %j', (line, id, title, form) => {
      const model = read(
        `flowchart TD\n  ${line}\n    A --> B\n  end\n  B --> C\n`,
      );
      expect(model.understood).toBe(true);
      expect(model.subgraphs).toHaveLength(1);
      expect(model.subgraphs[0]).toMatchObject({
        id,
        title,
        form,
        members: ['A', 'B'],
        parent: null,
      });
      expect(model.nodes.get('A')?.group).toBe(0);
      expect(model.nodes.get('C')?.group).toBeNull();
    });

    it('numbers unnamed subgraphs in the order they are closed', () => {
      const model = read(
        [
          'flowchart TD',
          '  subgraph Outer group',
          '    subgraph Inner group',
          '      A',
          '    end',
          '    B',
          '  end',
          '  subgraph named',
          '    C',
          '  end',
          '  subgraph Last group',
          '    D',
          '  end',
          '',
        ].join('\n'),
      );
      expect(model.subgraphs.map((subgraph) => subgraph.id)).toEqual([
        'subGraph1',
        'subGraph0',
        'named',
        'subGraph3',
      ]);
      expect(model.subgraphs[1].parent).toBe(0);
      expect(model.subgraphs[0].members).toEqual(['B']);
      expect(model.subgraphs[0].mentions).toEqual(['subGraph0', 'B']);
    });

    it('puts a node in the first subgraph to be closed that names it', () => {
      const model = read(
        [
          'flowchart TD',
          '  subgraph one',
          '    A --> B',
          '  end',
          '  subgraph two',
          '    B --> C',
          '  end',
          '  C --> D',
          '',
        ].join('\n'),
      );
      expect(model.subgraphs[0].members).toEqual(['A', 'B']);
      expect(model.subgraphs[1].members).toEqual(['C']);
      expect(model.nodes.get('B')?.group).toBe(0);
      expect(model.nodes.get('D')?.group).toBeNull();
    });

    it('takes an id that names a subgraph for the subgraph, not for a node', () => {
      const model = read(
        'flowchart TD\n  subgraph box [A box]\n    A\n  end\n  B --> box\n',
      );
      expect(nodeIds(model)).toEqual(['A', 'B']);
      expect(model.edges[0]).toMatchObject({ from: 'B', to: 'box' });
    });

    it('knows which statements are written in which subgraph', () => {
      const model = read(
        'flowchart TD\n  A\n  subgraph one\n    direction LR\n    B\n  end\n  C\n',
      );
      expect(model.understood).toBe(true);
      expect(model.statements.map((statement) => statement.scope)).toEqual([
        null,
        null,
        0,
        0,
        null,
        null,
      ]);
      expect(model.subgraphs[0]).toMatchObject({ open: 1, close: 4 });
    });

    it('does not understand a subgraph that is never closed', () => {
      const model = read('flowchart TD\n  subgraph one\n    A --> B\n');
      expect(model.understood).toBe(false);
    });
  });
});
