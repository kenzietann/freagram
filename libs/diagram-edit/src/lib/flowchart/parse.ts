import { locateDiagramHeader } from '@freagram/shared';
import { decodeLabel } from '../labels';
import type { Range } from '../text';

/**
 * A reader for flowchart source that remembers where everything is.
 *
 * Mermaid's own parser says what a flowchart *means*; to change one thing
 * in the source and leave the rest alone, the editor needs to know where
 * each thing is *written*. This reader follows the rules of Mermaid's
 * lexer closely enough to agree with it about ids, edges and groups — and
 * where it meets something it does not understand, it says so
 * (`FlowModel.understood`) rather than guess.
 */

export type FlowShape =
  | 'rect'
  | 'rounded'
  | 'stadium'
  | 'subroutine'
  | 'cylinder'
  | 'circle'
  | 'doublecircle'
  | 'diamond'
  | 'hexagon'
  | 'lean-right'
  | 'lean-left'
  | 'trapezoid'
  | 'trapezoid-alt'
  | 'odd'
  | 'ellipse'
  /** A shape this editor has no name for (one of the `@{ shape: … }` ones). */
  | 'other';

/** How each shape is written: `A[text]`, `A(text)`, `A{{text}}`… */
export const SHAPE_BRACKETS: Record<
  Exclude<FlowShape, 'other'>,
  readonly [open: string, close: string]
> = {
  rect: ['[', ']'],
  rounded: ['(', ')'],
  stadium: ['([', '])'],
  subroutine: ['[[', ']]'],
  cylinder: ['[(', ')]'],
  circle: ['((', '))'],
  doublecircle: ['(((', ')))'],
  diamond: ['{', '}'],
  hexagon: ['{{', '}}'],
  'lean-right': ['[/', '/]'],
  'lean-left': ['[\\', '\\]'],
  trapezoid: ['[/', '\\]'],
  'trapezoid-alt': ['[\\', '/]'],
  odd: ['>', ']'],
  ellipse: ['(-', '-)'],
};

/** Names of the same shapes in the `A@{ shape: … }` notation. */
export const SHAPE_NAMES: Record<Exclude<FlowShape, 'other'>, string> = {
  rect: 'rect',
  rounded: 'rounded',
  stadium: 'stadium',
  subroutine: 'fr-rect',
  cylinder: 'cyl',
  circle: 'circle',
  doublecircle: 'dbl-circ',
  diamond: 'diam',
  hexagon: 'hex',
  'lean-right': 'lean-r',
  'lean-left': 'lean-l',
  trapezoid: 'trap-b',
  'trapezoid-alt': 'trap-t',
  odd: 'odd',
  ellipse: 'ellipse',
};

const SHAPE_ALIASES: Record<string, FlowShape> = {
  rect: 'rect',
  rectangle: 'rect',
  proc: 'rect',
  process: 'rect',
  rounded: 'rounded',
  event: 'rounded',
  stadium: 'stadium',
  pill: 'stadium',
  terminal: 'stadium',
  'fr-rect': 'subroutine',
  subroutine: 'subroutine',
  subproc: 'subroutine',
  subprocess: 'subroutine',
  'framed-rectangle': 'subroutine',
  cyl: 'cylinder',
  cylinder: 'cylinder',
  database: 'cylinder',
  db: 'cylinder',
  circle: 'circle',
  circ: 'circle',
  'dbl-circ': 'doublecircle',
  'double-circle': 'doublecircle',
  diam: 'diamond',
  diamond: 'diamond',
  decision: 'diamond',
  question: 'diamond',
  hex: 'hexagon',
  hexagon: 'hexagon',
  prepare: 'hexagon',
  'lean-r': 'lean-right',
  'lean-right': 'lean-right',
  'in-out': 'lean-right',
  'lean-l': 'lean-left',
  'lean-left': 'lean-left',
  'out-in': 'lean-left',
  'trap-b': 'trapezoid',
  trapezoid: 'trapezoid',
  'trapezoid-bottom': 'trapezoid',
  priority: 'trapezoid',
  'trap-t': 'trapezoid-alt',
  'inv-trapezoid': 'trapezoid-alt',
  'trapezoid-top': 'trapezoid-alt',
  manual: 'trapezoid-alt',
  odd: 'odd',
  ellipse: 'ellipse',
};

/** A piece of text in the source, and what it says. */
export interface FlowLabel {
  /** The text as written, quotes included, without the space around it. */
  range: Range;
  text: string;
  quoted: boolean;
  markdown: boolean;
}

/** One place where a node is written: `id`, `id[Label]`, `id:::class`… */
export interface FlowNodeToken {
  id: string;
  idRange: Range;
  /** The id with everything attached to it. */
  range: Range;
  shape: {
    kind: FlowShape;
    open: Range;
    close: Range;
    label: FlowLabel;
  } | null;
  /** `@{ shape: …, label: … }` */
  data: {
    range: Range;
    shape: { kind: FlowShape; range: Range } | null;
    label: FlowLabel | null;
  } | null;
  /** `:::className` */
  classRange: Range | null;
  statement: number;
}

export type FlowLinkKind = 'normal' | 'thick' | 'dotted' | 'invisible';

/** An arrow between two (groups of) nodes: `-->`, `-.->|maybe|`, `-- no -->`. */
export interface FlowLink {
  /** The arrow, with its label and (`e1@`) id if it has them. */
  range: Range;
  kind: FlowLinkKind;
  /** The arrow as it would be written without a label. */
  plain: string;
  label:
    | (FlowLabel & {
        /** `-->|text|` or `-- text -->` */
        form: 'pipe' | 'inline';
      })
    | null;
  /** `e1@-->`: an id given to the edge in the source. */
  id: string | null;
}

/** Nodes joined by `&`: `A & B`. */
export interface FlowNodeGroup {
  range: Range;
  nodes: FlowNodeToken[];
}

interface StatementBase {
  index: number;
  /** The statement itself, without the space, `;` or comment around it. */
  range: Range;
  /** The subgraph it is written in (an index into `subgraphs`), if any. */
  scope: number | null;
}

/** `A --> B`, `A[Label]`, `A & B -->|x| C --> D` */
export interface ChainStatement extends StatementBase {
  type: 'chain';
  groups: FlowNodeGroup[];
  links: FlowLink[];
}

export interface SubgraphStatement extends StatementBase {
  type: 'subgraph';
  subgraph: number;
}

export interface EndStatement extends StatementBase {
  type: 'end';
  subgraph: number;
}

/** `style A …`, `class A,B name`, `click A …`: statements that name nodes. */
export interface NodeListStatement extends StatementBase {
  type: 'nodes';
  keyword: 'style' | 'class' | 'click';
  ids: Array<{ id: string; range: Range }>;
}

/** `linkStyle 0,2 …`: names edges by their position. */
export interface LinkStyleStatement extends StatementBase {
  type: 'linkStyle';
  indices: Array<{ index: number; range: Range }>;
}

/** Statements the editor has no need to look into (`classDef`, `direction`…). */
export interface PlainStatement extends StatementBase {
  type: 'plain';
  keyword: string;
}

export type FlowStatement =
  | ChainStatement
  | SubgraphStatement
  | EndStatement
  | NodeListStatement
  | LinkStyleStatement
  | PlainStatement;

export interface FlowNode {
  id: string;
  /** What the node says: its label, or its id if it has none. */
  text: string;
  shape: FlowShape;
  /** Everywhere it is written, in order. */
  tokens: FlowNodeToken[];
  /** Where its label and shape come from: the last place that gives them. */
  defining: FlowNodeToken | null;
  /** The subgraph it is drawn in (an index into `subgraphs`), if any. */
  group: number | null;
}

export interface FlowEdge {
  /** Mermaid's id for it: `L_from_to_0`, or the one given in the source. */
  key: string;
  /** Its position among all edges, which `linkStyle` refers to. */
  index: number;
  from: string;
  to: string;
  statement: number;
  /** Which link of that statement draws it. */
  link: number;
  /** The same link draws other edges too (`A & B --> C`). */
  shared: boolean;
}

export interface FlowSubgraph {
  /** Mermaid's id: the one in the source, or `subGraph0`, `subGraph1`… */
  id: string;
  title: string;
  index: number;
  parent: number | null;
  /** The `subgraph …` line and the `end` that closes it. */
  open: number;
  close: number | null;
  /** The id as written, if it is. */
  idRange: Range | null;
  /** The title as written, if it is written apart from the id. */
  titleLabel: FlowLabel | null;
  /** How the first line is written. */
  form: 'bracket' | 'bare' | 'quoted' | 'none';
  /** Ids named directly in it: nodes, and subgraphs written inside it. */
  mentions: string[];
  /** The nodes Mermaid draws inside it. */
  members: string[];
  /**
   * Everything it ends up with: its nodes, and the subgraphs written in
   * it. A subgraph that ends up with nothing is not drawn at all.
   */
  owns: string[];
}

export interface FlowModel {
  code: string;
  /** `flowchart TD` */
  header: Range;
  statements: FlowStatement[];
  nodes: Map<string, FlowNode>;
  edges: FlowEdge[];
  subgraphs: FlowSubgraph[];
  /**
   * False if part of the source was not understood. What was understood is
   * still correct, but an edit could then act on the wrong edge: such a
   * source is not offered for visual editing.
   */
  understood: boolean;
}

const HEADER =
  /(flowchart-elk|flowchart|graph)(?![\w-])[ \t]*(TB|TD|BT|RL|LR)?/y;
const DIRECTION = /direction[ \t]+(TB|TD|BT|RL|LR)(?![\w-])/y;
const KEYWORD = /[A-Za-z]+/y;
const LINK_ID = /[^\s"[\](){}|]+@(?=[^{"])/y;

const LINKS: ReadonlyArray<{
  kind: FlowLinkKind;
  /** The whole arrow, when it has no text inside it. */
  whole: RegExp;
  /** The first half of an arrow with text inside it: `-- text -->` */
  opens?: RegExp;
  /** …and its second half. */
  closes?: RegExp;
}> = [
  {
    kind: 'normal',
    whole: /[xo<]?--+[-xo>]/y,
    opens: /[xo<]?--/y,
    closes: /--+[-xo>]/g,
  },
  {
    kind: 'thick',
    whole: /[xo<]?==+[=xo>]/y,
    opens: /[xo<]?==/y,
    closes: /==+[=xo>]/g,
  },
  {
    kind: 'dotted',
    whole: /[xo<]?-?\.+-[xo>]?/y,
    opens: /[xo<]?-\./y,
    closes: /\.+-[xo>]?/g,
  },
  { kind: 'invisible', whole: /~~~+/y },
];

/** Openers, longest first, each with the closers that can end it. */
const OPENERS: ReadonlyArray<
  readonly [open: string, closers: ReadonlyArray<readonly [string, FlowShape]>]
> = [
  ['(((', [[')))', 'doublecircle']]],
  ['((', [['))', 'circle']]],
  ['([', [['])', 'stadium']]],
  ['(-', [['-)', 'ellipse']]],
  ['[[', [[']]', 'subroutine']]],
  ['[(', [[')]', 'cylinder']]],
  [
    '[/',
    [
      ['/]', 'lean-right'],
      ['\\]', 'trapezoid'],
    ],
  ],
  [
    '[\\',
    [
      ['\\]', 'lean-left'],
      ['/]', 'trapezoid-alt'],
    ],
  ],
  ['{{', [['}}', 'hexagon']]],
  ['[', [[']', 'rect']]],
  ['(', [[')', 'rounded']]],
  ['{', [['}', 'diamond']]],
  ['>', [[']', 'odd']]],
];

/** Thrown inside the reader when a statement is not what it understands. */
class NotUnderstood extends Error {}

function isIdChar(code: string, position: number): boolean {
  const char = code[position];
  if (char === undefined) return false;
  if (/[A-Za-z0-9_!#$&'*+.`?\\/]/.test(char)) return true;
  const next = code[position + 1];
  // A dash belongs to the id unless an arrow starts here: `a-b`, not `a-->`.
  if (char === '-') return next !== undefined && !/[>\-.]/.test(next);
  if (char === '=') return next !== '=';
  if (char === '%') return next !== '%';
  // Letters of every other alphabet.
  return char.charCodeAt(0) >= 0xaa && !/\s/.test(char);
}

class Reader {
  position = 0;
  readonly statements: FlowStatement[] = [];
  readonly subgraphs: FlowSubgraph[] = [];
  understood = true;
  /** Subgraphs that are open at the current position, innermost last. */
  private readonly open: number[] = [];

  constructor(readonly code: string) {}

  // --- Moving about ------------------------------------------------------------------
  private at(text: string): boolean {
    return this.code.startsWith(text, this.position);
  }

  private match(pattern: RegExp): RegExpExecArray | null {
    pattern.lastIndex = this.position;
    return pattern.exec(this.code);
  }

  private get done(): boolean {
    return this.position >= this.code.length;
  }

  /** Spaces and tabs, not line breaks. */
  private skipSpaces(): void {
    while (/[ \t\r]/.test(this.code[this.position] ?? '')) this.position++;
  }

  private skipWhitespace(): void {
    while (/\s/.test(this.code[this.position] ?? '')) this.position++;
  }

  private endOfLine(from = this.position): number {
    const end = this.code.indexOf('\n', from);
    return end === -1 ? this.code.length : end;
  }

  /** End of what is written on this line: before a trailing `\r` and space. */
  private endOfText(from: number, to: number): number {
    let end = to;
    while (end > from && /\s/.test(this.code[end - 1])) end--;
    return end;
  }

  private get scope(): number | null {
    return this.open.at(-1) ?? null;
  }

  // --- The body -------------------------------------------------------------------------
  /** Reads the header, then every statement after it. */
  read(headerOffset: number): Range | null {
    this.position = headerOffset;
    const header = this.match(HEADER);
    if (!header) return null;
    this.position += header[0].length;
    const headerRange = {
      from: headerOffset,
      to: this.endOfText(headerOffset, this.position),
    };
    // Anything else on the header line belongs to it (`graph TD;`).
    this.skipSpaces();
    if (this.at(';')) this.position++;

    while (!this.done) {
      this.skipSpaces();
      const char = this.code[this.position];
      if (char === '\n' || char === ';') {
        this.position++;
      } else if (this.at('%%{')) {
        const end = this.code.indexOf('}%%', this.position);
        this.position = end === -1 ? this.code.length : end + 3;
      } else if (this.at('%%')) {
        this.position = this.endOfLine();
      } else if (!this.done) {
        this.statement();
      }
    }
    // A subgraph without its `end` is not a flowchart Mermaid can draw.
    if (this.open.length > 0) this.understood = false;
    return headerRange;
  }

  private statement(): void {
    const start = this.position;
    const index = this.statements.length;
    try {
      const word = this.match(KEYWORD)?.[0] ?? '';
      const after = this.code[start + word.length] ?? '\n';
      const standsAlone = /[\s;]/.test(after);
      if (word === 'subgraph' && standsAlone) {
        this.subgraph(start, index);
      } else if (word === 'end' && standsAlone) {
        this.end(start, index);
      } else if (word === 'direction' && this.match(DIRECTION)) {
        this.plain(start, index, word);
      } else if (
        (word === 'style' || word === 'class' || word === 'click') &&
        /\s/.test(after)
      ) {
        this.nodeList(start, index, word);
      } else if (word === 'linkStyle' && /\s/.test(after)) {
        this.linkStyle(start, index);
      } else if (word === 'classDef' && /\s/.test(after)) {
        this.plain(start, index, word);
      } else if (
        (word === 'accTitle' || word === 'accDescr') &&
        /[\s:{]/.test(after)
      ) {
        this.accessibility(start, index, word);
      } else {
        this.chain(start, index);
      }
    } catch (error) {
      if (!(error instanceof NotUnderstood)) throw error;
      // Leave it alone, and carry on with the next line.
      this.understood = false;
      this.statements.length = index;
      this.position = this.endOfLine(start);
      this.statements.push({
        type: 'plain',
        keyword: '',
        index,
        range: { from: start, to: this.endOfText(start, this.position) },
        scope: this.scope,
      });
    }
  }

  /**
   * What may follow a statement on its line: space, or a `;`. Not a comment:
   * `%%` makes a comment of a whole line only, and Mermaid refuses one
   * behind a statement.
   */
  private finish(): void {
    this.skipSpaces();
    if (this.done || this.at('\n')) return;
    if (this.at(';')) {
      this.position++;
      return;
    }
    throw new NotUnderstood();
  }

  private plain(start: number, index: number, keyword: string): void {
    this.position = this.endOfLine(start);
    this.statements.push({
      type: 'plain',
      keyword,
      index,
      range: { from: start, to: this.endOfText(start, this.position) },
      scope: this.scope,
    });
  }

  private accessibility(start: number, index: number, keyword: string): void {
    this.position = start + keyword.length;
    this.skipSpaces();
    if (this.at('{')) {
      // `accDescr { … }` runs over several lines.
      const end = this.code.indexOf('}', this.position);
      if (end === -1) throw new NotUnderstood();
      this.position = end + 1;
      this.statements.push({
        type: 'plain',
        keyword,
        index,
        range: { from: start, to: this.position },
        scope: this.scope,
      });
      return;
    }
    this.plain(start, index, keyword);
  }

  /** `style A fill:#f00`, `class A,B wide`, `click A callback` */
  private nodeList(
    start: number,
    index: number,
    keyword: 'style' | 'class' | 'click',
  ): void {
    this.position = start + keyword.length;
    this.skipSpaces();
    const ids: NodeListStatement['ids'] = [];
    for (;;) {
      const from = this.position;
      while (isIdChar(this.code, this.position)) this.position++;
      if (this.position === from) throw new NotUnderstood();
      ids.push({
        id: this.code.slice(from, this.position),
        range: { from, to: this.position },
      });
      if (keyword === 'click' || !this.at(',')) break;
      this.position++;
    }
    this.position = this.endOfLine(start);
    this.statements.push({
      type: 'nodes',
      keyword,
      ids,
      index,
      range: { from: start, to: this.endOfText(start, this.position) },
      scope: this.scope,
    });
  }

  /** `linkStyle 0,1 stroke:#f00` / `linkStyle default …` */
  private linkStyle(start: number, index: number): void {
    this.position = start + 'linkStyle'.length;
    this.skipSpaces();
    const indices: LinkStyleStatement['indices'] = [];
    for (;;) {
      const number = this.match(/\d+/y);
      if (!number) break;
      indices.push({
        index: Number(number[0]),
        range: { from: this.position, to: this.position + number[0].length },
      });
      this.position += number[0].length;
      if (!this.at(',')) break;
      this.position++;
    }
    this.position = this.endOfLine(start);
    this.statements.push({
      type: 'linkStyle',
      indices,
      index,
      range: { from: start, to: this.endOfText(start, this.position) },
      scope: this.scope,
    });
  }

  // --- Subgraphs ------------------------------------------------------------------------
  private subgraph(start: number, index: number): void {
    this.position = start + 'subgraph'.length;
    this.skipSpaces();
    const subgraph: FlowSubgraph = {
      id: '',
      title: '',
      index: this.subgraphs.length,
      parent: this.scope,
      open: index,
      close: null,
      idRange: null,
      titleLabel: null,
      form: 'none',
      mentions: [],
      members: [],
      owns: [],
    };

    if (this.at('"')) {
      // subgraph "A title"
      const label = this.quoted();
      subgraph.form = 'quoted';
      subgraph.titleLabel = label;
      subgraph.title = label.text;
      // Mermaid takes a title without a space in it for the id as well.
      if (!/\s/.test(label.text)) subgraph.id = label.text;
    } else if (!this.done && !/[\n;]/.test(this.code[this.position])) {
      const from = this.position;
      // Up to a `[` (a title follows), or to the end of the statement.
      while (!this.done && !/[\n;[]/.test(this.code[this.position])) {
        this.position++;
      }
      const to = this.endOfText(from, this.position);
      const text = this.code.slice(from, to);
      if (!text) throw new NotUnderstood();
      if (this.at('[')) {
        // subgraph id [A title]
        if (/\s/.test(text)) throw new NotUnderstood();
        this.position++;
        const label = this.label([']']);
        this.position = label.closeEnd;
        subgraph.form = 'bracket';
        subgraph.id = text;
        subgraph.idRange = { from, to };
        subgraph.titleLabel = label.label;
        subgraph.title = label.label.text;
      } else {
        // subgraph Title   (which is the id too, unless it has a space)
        subgraph.form = 'bare';
        subgraph.title = text;
        subgraph.titleLabel = {
          range: { from, to },
          text,
          quoted: false,
          markdown: false,
        };
        if (!/\s/.test(text)) {
          subgraph.id = text;
          subgraph.idRange = { from, to };
        }
      }
    }

    const to = this.endOfText(start, this.position);
    this.finish();
    this.statements.push({
      type: 'subgraph',
      subgraph: subgraph.index,
      index,
      range: { from: start, to },
      scope: subgraph.parent,
    });
    this.subgraphs.push(subgraph);
    this.open.push(subgraph.index);
  }

  private end(start: number, index: number): void {
    const subgraph = this.open.pop();
    if (subgraph === undefined) throw new NotUnderstood();
    this.position = start + 'end'.length;
    this.finish();
    this.subgraphs[subgraph].close = index;
    this.statements.push({
      type: 'end',
      subgraph,
      index,
      range: { from: start, to: start + 'end'.length },
      scope: this.scope,
    });
  }

  // --- Nodes and edges --------------------------------------------------------------------
  private chain(start: number, index: number): void {
    const groups: FlowNodeGroup[] = [this.group(index)];
    const links: FlowLink[] = [];
    for (;;) {
      const before = this.position;
      // An arrow may stand on the next line; so may the node after it.
      this.skipWhitespace();
      const link = this.link();
      if (!link) {
        this.position = before;
        break;
      }
      this.skipWhitespace();
      links.push(link);
      groups.push(this.group(index));
    }
    const to = this.position;
    this.finish();
    this.statements.push({
      type: 'chain',
      groups,
      links,
      index,
      range: { from: start, to },
      scope: this.scope,
    });
  }

  /** `A`, or `A & B & C` */
  private group(statement: number): FlowNodeGroup {
    const nodes = [this.node(statement)];
    for (;;) {
      const before = this.position;
      this.skipSpaces();
      // (Right behind letters, `&` is part of the id — `A&B` is one node —
      // and never gets here.)
      if (!this.at('&')) {
        this.position = before;
        break;
      }
      this.position++;
      this.skipSpaces();
      nodes.push(this.node(statement));
    }
    return {
      range: {
        from: nodes[0].range.from,
        to: nodes[nodes.length - 1].range.to,
      },
      nodes,
    };
  }

  private node(statement: number): FlowNodeToken {
    const from = this.position;
    while (isIdChar(this.code, this.position)) this.position++;
    if (this.position === from) throw new NotUnderstood();
    const idRange = { from, to: this.position };
    const token: FlowNodeToken = {
      id: this.code.slice(from, this.position),
      idRange,
      range: idRange,
      shape: null,
      data: null,
      classRange: null,
      statement,
    };

    for (const [open, closers] of OPENERS) {
      if (!this.at(open)) continue;
      const openRange = {
        from: this.position,
        to: this.position + open.length,
      };
      this.position = openRange.to;
      const { label, close, closeEnd, shape } = this.label(
        closers.map(([closer]) => closer),
        closers,
      );
      this.position = closeEnd;
      token.shape = {
        kind: shape,
        open: openRange,
        close: { from: close, to: closeEnd },
        label,
      };
      break;
    }
    // `[|…|…]`: a notation this editor does not write.
    if (!token.shape && this.at('[|')) throw new NotUnderstood();

    if (this.at('@{')) token.data = this.data();
    if (this.at(':::')) {
      const start = this.position;
      this.position += 3;
      const name = this.position;
      while (isIdChar(this.code, this.position)) this.position++;
      if (this.position === name) throw new NotUnderstood();
      token.classRange = { from: start, to: this.position };
    }
    token.range = { from, to: this.position };
    return token;
  }

  /** `"…"`, from its opening quote; leaves the position behind the closing one. */
  private quoted(): FlowLabel {
    const from = this.position;
    const end = this.code.indexOf('"', from + 1);
    if (end === -1) throw new NotUnderstood();
    this.position = end + 1;
    const raw = this.code.slice(from, this.position);
    return { range: { from, to: this.position }, ...decodeLabel(raw) };
  }

  /**
   * The text inside a pair of brackets, starting right behind the opening
   * one. Does not move the position.
   */
  private label(
    closers: readonly string[],
    shapes: ReadonlyArray<readonly [string, FlowShape]> = [],
  ): { label: FlowLabel; close: number; closeEnd: number; shape: FlowShape } {
    const start = this.position;
    let from = start;
    while (/\s/.test(this.code[from] ?? '')) from++;

    let to: number;
    let close: number;
    let closer: string | undefined;
    if (this.code[from] === '"') {
      const end = this.code.indexOf('"', from + 1);
      if (end === -1) throw new NotUnderstood();
      to = end + 1;
      close = to;
      while (/\s/.test(this.code[close] ?? '')) close++;
      closer = closers.find((candidate) =>
        this.code.startsWith(candidate, close),
      );
    } else {
      // Unquoted text cannot hold a bracket, so the first closer ends it.
      close = -1;
      for (const candidate of closers) {
        const found = this.code.indexOf(candidate, from);
        if (found !== -1 && (close === -1 || found < close)) {
          close = found;
          closer = candidate;
        }
      }
      to = close;
      while (to > from && /\s/.test(this.code[to - 1])) to--;
      if (close !== -1 && /[[\](){}"|]/.test(this.code.slice(from, to))) {
        throw new NotUnderstood();
      }
    }
    if (closer === undefined || close === -1 || to <= from) {
      throw new NotUnderstood();
    }
    return {
      label: {
        range: { from, to },
        ...decodeLabel(this.code.slice(from, to)),
      },
      close,
      closeEnd: close + closer.length,
      shape: shapes.find(([candidate]) => candidate === closer)?.[1] ?? 'rect',
    };
  }

  /** `@{ shape: diam, label: "Sure?" }` */
  private data(): NonNullable<FlowNodeToken['data']> {
    const from = this.position;
    let position = from + 2;
    for (;;) {
      const char = this.code[position];
      if (char === undefined) throw new NotUnderstood();
      if (char === '}') break;
      if (char === '"' || char === "'") {
        const end = this.code.indexOf(char, position + 1);
        if (end === -1) throw new NotUnderstood();
        position = end;
      }
      position++;
    }
    this.position = position + 1;
    const inside = this.code.slice(from + 2, position);
    const offset = from + 2;

    const shape = /(?:^|[\s,{])shape\s*:\s*([\w-]+)/.exec(inside);
    const label = /(?:^|[\s,{])label\s*:\s*("[^"]*"|[^,"'\n}]+)/.exec(inside);
    const at = (found: RegExpExecArray): Range => {
      const start = offset + found.index + found[0].length - found[1].length;
      return { from: start, to: start + found[1].trimEnd().length };
    };
    return {
      range: { from, to: this.position },
      shape: shape
        ? {
            kind: SHAPE_ALIASES[shape[1].toLowerCase()] ?? 'other',
            range: at(shape),
          }
        : null,
      label: label
        ? { range: at(label), ...decodeLabel(label[1].trimEnd()) }
        : null,
    };
  }

  private link(): FlowLink | null {
    const from = this.position;
    let id: string | null = null;
    const linkId = this.match(LINK_ID);
    if (linkId) {
      id = linkId[0].slice(0, -1);
      this.position += linkId[0].length;
    }
    const arrow = this.position;

    for (const { kind, whole, opens, closes } of LINKS) {
      const complete = this.match(whole);
      if (complete) {
        this.position += complete[0].length;
        const link: FlowLink = {
          range: { from, to: this.position },
          kind,
          plain: complete[0],
          label: null,
          id,
        };
        // -->|text|
        const before = this.position;
        this.skipSpaces();
        if (this.at('|')) {
          this.position++;
          const { label, closeEnd } = this.label(['|']);
          this.position = closeEnd;
          link.label = { ...label, form: 'pipe' };
          link.range = { from, to: this.position };
        } else {
          this.position = before;
        }
        return link;
      }

      const opening = opens && closes ? this.match(opens) : null;
      if (opening && closes) {
        // -- text -->
        const textStart = arrow + opening[0].length;
        closes.lastIndex = textStart;
        const closing = closes.exec(this.code);
        const lineEnd = this.endOfLine(textStart);
        if (!closing || closing.index > lineEnd) throw new NotUnderstood();
        let labelFrom = textStart;
        let labelTo = closing.index;
        while (labelFrom < labelTo && /\s/.test(this.code[labelFrom])) {
          labelFrom++;
        }
        while (labelTo > labelFrom && /\s/.test(this.code[labelTo - 1])) {
          labelTo--;
        }
        if (labelTo <= labelFrom) throw new NotUnderstood();
        this.position = closing.index + closing[0].length;
        // The two halves, put together, are the arrow without its text.
        const start = /^[xo<]/.exec(opening[0])?.[0] ?? '';
        const plain =
          kind === 'dotted'
            ? `${start}-${closing[0]}`
            : `${start}${closing[0]}`;
        return {
          range: { from, to: this.position },
          kind,
          plain,
          label: {
            range: { from: labelFrom, to: labelTo },
            ...decodeLabel(this.code.slice(labelFrom, labelTo)),
            form: 'inline',
          },
          id,
        };
      }
    }
    // An id with no arrow behind it was not a link after all.
    this.position = from;
    return null;
  }
}

/**
 * Reads flowchart source. Null if the source is not a flowchart at all.
 * Never throws.
 */
export function parseFlowchart(code: string): FlowModel | null {
  const reader = new Reader(code);
  let header: Range | null;
  try {
    header = reader.read(locateDiagramHeader(code).offset);
  } catch {
    return null;
  }
  if (!header) return null;

  const { statements, subgraphs } = reader;
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const counts = new Map<string, number>();
  const usedIds = new Set<string>();
  const subgraphIds = new Set<string>();

  // Mermaid names a subgraph when it reaches its `end`, counting as it goes.
  const closed = subgraphs
    .filter((subgraph) => subgraph.close !== null)
    .sort((a, b) => (a.close ?? 0) - (b.close ?? 0));
  closed.forEach((subgraph, order) => {
    if (!subgraph.id) subgraph.id = `subGraph${order}`;
    subgraphIds.add(subgraph.id);
  });

  for (const statement of statements) {
    if (statement.type === 'subgraph' && statement.scope !== null) {
      subgraphs[statement.scope].mentions.push(
        subgraphs[statement.subgraph].id,
      );
    }
    if (statement.type !== 'chain') continue;

    for (const group of statement.groups) {
      for (const token of group.nodes) {
        if (statement.scope !== null) {
          subgraphs[statement.scope].mentions.push(token.id);
        }
        // An id that names a subgraph stands for that subgraph.
        if (subgraphIds.has(token.id)) continue;
        let node = nodes.get(token.id);
        if (!node) {
          node = {
            id: token.id,
            text: token.id,
            shape: 'rect',
            tokens: [],
            defining: null,
            group: null,
          };
          nodes.set(token.id, node);
        }
        node.tokens.push(token);
        const label = token.shape?.label ?? token.data?.label;
        const shape = token.shape?.kind ?? token.data?.shape?.kind;
        if (label) node.text = label.text;
        if (shape) node.shape = shape;
        if (label || shape) node.defining = token;
      }
    }

    statement.links.forEach((link, linkIndex) => {
      const starts = statement.groups[linkIndex].nodes;
      const ends = statement.groups[linkIndex + 1].nodes;
      for (const start of starts) {
        for (const end of ends) {
          // An id given in the source goes to one edge of the bundle.
          const named =
            link.id !== null &&
            start === starts[starts.length - 1] &&
            end === ends[0] &&
            !usedIds.has(link.id);
          const pair = `${start.id}\u0000${end.id}`;
          const before = counts.get(pair) ?? 0;
          counts.set(pair, before + 1);
          // Mermaid's numbering of edges between the same two nodes: 0, 2, 3…
          const key = named
            ? (link.id as string)
            : `L_${start.id}_${end.id}_${before === 0 ? 0 : before + 1}`;
          usedIds.add(key);
          edges.push({
            key,
            index: edges.length,
            from: start.id,
            to: end.id,
            statement: statement.index,
            link: linkIndex,
            shared: starts.length > 1 || ends.length > 1,
          });
        }
      }
    });
  }

  // A node is drawn in the first subgraph (in order of their `end`) that
  // names it.
  const owner = new Map<string, number>();
  for (const subgraph of closed) {
    for (const id of new Set(subgraph.mentions)) {
      if (owner.has(id) || id === subgraph.id) continue;
      owner.set(id, subgraph.index);
      subgraph.owns.push(id);
      if (nodes.has(id)) subgraph.members.push(id);
    }
  }
  for (const node of nodes.values()) node.group = owner.get(node.id) ?? null;

  return {
    code,
    header,
    statements,
    nodes,
    edges,
    subgraphs,
    understood: reader.understood,
  };
}
