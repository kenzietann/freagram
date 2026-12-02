import { encodeLabel } from '../labels';
import {
  type Range,
  type TextEdit,
  applyEdits,
  indentAt,
  insertLinesAfter,
  lineEnd,
  lineStart,
  newlineOf,
  nextLineStart,
  removal,
} from '../text';
import {
  type ChainStatement,
  type FlowEdge,
  type FlowModel,
  type FlowNodeToken,
  type FlowShape,
  type FlowSubgraph,
  SHAPE_BRACKETS,
  SHAPE_NAMES,
  parseFlowchart,
} from './parse';

/**
 * Changes to a flowchart, each written back into its source as the
 * smallest edit that does the job. Everything that is not part of the
 * change — spacing, comments, the order of statements — stays as it was.
 *
 * Every function returns the new source, or a sentence saying why not.
 */
export type Outcome = { code: string } | { reason: string };

export const NEW_NODE_TEXT = 'New node';
export const NEW_GROUP_TEXT = 'Group';

/** How an edge is drawn, as far as this editor offers a choice. */
export const EDGE_ARROWS = {
  arrow: '-->',
  line: '---',
  dotted: '-.->',
  thick: '==>',
} as const;
export type EdgeArrow = keyof typeof EDGE_ARROWS;

const slice = (model: FlowModel, range: Range) =>
  model.code.slice(range.from, range.to);

/** What may stand behind a statement on its line and go with it: its `;`. */
const TRAILING = /^[ \t]*;?[ \t\r]*$/;
const drop = (model: FlowModel, range: Range) =>
  removal(model.code, range, TRAILING);

function chainOf(model: FlowModel, index: number): ChainStatement {
  const statement = model.statements[index];
  if (statement.type !== 'chain') throw new Error('Not a chain statement');
  return statement;
}

// --- Where new lines go, and how they are indented ---------------------------------

/** The indentation of statements that are not inside any subgraph. */
function bodyIndent(model: FlowModel): string {
  const first = model.statements.find(
    (statement) =>
      statement.scope === null &&
      lineStart(model.code, statement.range.from) > model.header.from,
  );
  return first ? indentAt(model.code, first.range.from) : '    ';
}

/** One step of indentation, as this source does it. */
function indentUnit(model: FlowModel): string {
  const body = bodyIndent(model);
  const inner = model.statements.find((statement) => statement.scope !== null);
  if (inner) {
    const own = indentAt(model.code, inner.range.from);
    const outer = indentAt(
      model.code,
      model.statements[model.subgraphs[inner.scope as number].open].range.from,
    );
    if (own.startsWith(outer) && own.length > outer.length) {
      return own.slice(outer.length);
    }
  }
  return body || '    ';
}

/**
 * A position on the line after which new top-level nodes and edges go: the
 * last line that draws something. Styling (`classDef`, `linkStyle`…) that
 * people keep at the bottom stays at the bottom — and, coming after every
 * edge, keeps pointing at the edges it pointed at.
 */
function anchor(model: FlowModel): number {
  const last = model.statements.findLast(
    (statement) =>
      statement.scope === null &&
      (statement.type === 'chain' || statement.type === 'end'),
  );
  return (last ?? { range: model.header }).range.to;
}

function taken(model: FlowModel): Set<string> {
  return new Set([
    ...model.nodes.keys(),
    ...model.subgraphs.map((subgraph) => subgraph.id),
    ...model.edges.map((edge) => edge.key),
  ]);
}

/** An id for a new node, in the style of the ones the source already has. */
export function nextNodeId(model: FlowModel): string {
  const used = taken(model);
  const ids = [...model.nodes.keys()];

  // A, B, C… → the next letter.
  if (ids.length > 0 && ids.every((id) => /^[A-Z]$/.test(id))) {
    const highest = Math.max(...ids.map((id) => id.charCodeAt(0)));
    for (let code = highest + 1; code <= 90; code++) {
      const letter = String.fromCharCode(code);
      if (!used.has(letter)) return letter;
    }
  }
  // step1, step2… → step3. Otherwise n1, n2…
  const counts = new Map<string, { uses: number; highest: number }>();
  for (const id of ids) {
    const match = /^([A-Za-z_]+)(\d+)$/.exec(id);
    if (!match) continue;
    const entry = counts.get(match[1]) ?? { uses: 0, highest: 0 };
    entry.uses++;
    entry.highest = Math.max(entry.highest, Number(match[2]));
    counts.set(match[1], entry);
  }
  const [prefix, { highest }] = [...counts].sort(
    (a, b) => b[1].uses - a[1].uses,
  )[0] ?? ['n', { highest: 0 }];
  for (let number = highest + 1; ; number++) {
    if (!used.has(`${prefix}${number}`)) return `${prefix}${number}`;
  }
}

function nextGroupId(model: FlowModel): string {
  const used = taken(model);
  for (let number = 1; ; number++) {
    if (!used.has(`group${number}`)) return `group${number}`;
  }
}

/** The id Mermaid will give the next edge from `from` to `to`. */
export function nextEdgeKey(
  model: FlowModel,
  from: string,
  to: string,
): string {
  const existing = model.edges.filter(
    (edge) => edge.from === from && edge.to === to,
  ).length;
  return `L_${from}_${to}_${existing === 0 ? 0 : existing + 1}`;
}

function finish(model: FlowModel, edits: TextEdit[]): Outcome {
  const code = applyEdits(model.code, edits);
  // What was just written must be something this editor can read again.
  if (!parseFlowchart(code)?.understood) {
    return { reason: 'That change could not be written into the code.' };
  }
  return { code };
}

// --- Nodes ----------------------------------------------------------------------------

export function setNodeText(
  model: FlowModel,
  id: string,
  text: string,
): Outcome {
  const node = model.nodes.get(id);
  if (!node) return { reason: 'That node is no longer in the diagram.' };
  if (!text.trim()) return { reason: 'A node needs some text.' };

  const token = node.defining ?? node.tokens[0];
  const label = token.shape?.label ?? token.data?.label;
  if (label) {
    return finish(model, [
      {
        ...label.range,
        insert: encodeLabel(text, {
          // Inside `@{ … }` a label is always in quotes.
          quoted: label.quoted || !token.shape,
          markdown: label.markdown,
        }),
      },
    ]);
  }
  if (token.data) {
    // `@{ shape: diam }` → `@{ shape: diam, label: "…" }`
    let at = token.data.range.to - 1;
    while (/\s/.test(model.code[at - 1])) at--;
    const insert = `, label: ${encodeLabel(text, { quoted: true })}`;
    return finish(model, [{ from: at, to: at, insert }]);
  }
  if (text.trim() === id) return { code: model.code };
  // A bare id: give it a label in brackets.
  const at = token.idRange.to;
  return finish(model, [
    { from: at, to: at, insert: `[${encodeLabel(text)}]` },
  ]);
}

export function setNodeShape(
  model: FlowModel,
  id: string,
  shape: FlowShape,
): Outcome {
  const node = model.nodes.get(id);
  if (!node) return { reason: 'That node is no longer in the diagram.' };
  if (shape === 'other') return { reason: 'That is not a shape to choose.' };
  const [open, close] = SHAPE_BRACKETS[shape];
  const token = node.defining ?? node.tokens[0];

  if (token.shape) {
    const { label } = token.shape;
    return finish(model, [
      { ...token.shape.open, insert: open },
      {
        ...label.range,
        // Text that was safe between `[` and `]` may not be between `[/`
        // and `/]`: slashes and dashes go in quotes, whatever the shape.
        insert: encodeLabel(label.text, {
          quoted: label.quoted || /[\\/-]/.test(label.text),
          markdown: label.markdown,
        }),
      },
      { ...token.shape.close, insert: close },
    ]);
  }
  if (token.data?.shape) {
    return finish(model, [
      { ...token.data.shape.range, insert: SHAPE_NAMES[shape] },
    ]);
  }
  if (token.data) {
    const at = token.data.range.from + 2;
    return finish(model, [
      { from: at, to: at, insert: ` shape: ${SHAPE_NAMES[shape]},` },
    ]);
  }
  const at = token.idRange.to;
  return finish(model, [
    { from: at, to: at, insert: `${open}${encodeLabel(node.text)}${close}` },
  ]);
}

/** Adds a node; if `from` is given, with an edge to it from that node. */
export function addNode(
  model: FlowModel,
  from?: string,
  text = NEW_NODE_TEXT,
): Outcome & { id?: string } {
  if (from !== undefined && !model.nodes.has(from)) {
    return { reason: 'That node is no longer in the diagram.' };
  }
  const id = nextNodeId(model);
  const node = `${id}[${encodeLabel(text.trim() || NEW_NODE_TEXT)}]`;
  const line = bodyIndent(model) + (from ? `${from} --> ${node}` : node);
  const outcome = finish(model, [
    insertLinesAfter(model.code, anchor(model), [line]),
  ]);
  return 'code' in outcome ? { ...outcome, id } : outcome;
}

// --- Edges ----------------------------------------------------------------------------

function known(model: FlowModel, id: string): boolean {
  return (
    model.nodes.has(id) ||
    model.subgraphs.some((subgraph) => subgraph.id === id)
  );
}

export function connect(
  model: FlowModel,
  from: string,
  to: string,
): Outcome & { key?: string } {
  if (!known(model, from) || !known(model, to)) {
    return { reason: 'One of the two is no longer in the diagram.' };
  }
  const key = nextEdgeKey(model, from, to);
  const outcome = finish(model, [
    insertLinesAfter(model.code, anchor(model), [
      `${bodyIndent(model)}${from} --> ${to}`,
    ]),
  ]);
  return 'code' in outcome ? { ...outcome, key } : outcome;
}

/**
 * `A & B --> C` draws two edges with one arrow. To change one of them the
 * statement is first written out edge by edge; the edges keep their order,
 * and so their ids.
 */
function unbundled(model: FlowModel, edge: FlowEdge): FlowModel | null {
  if (!edge.shared) return model;
  const statement = chainOf(model, edge.statement);
  const written = new Set<FlowNodeToken>();
  const write = (token: FlowNodeToken) => {
    // What is attached to a node (its label, its class) is written once.
    if (written.has(token)) return token.id;
    written.add(token);
    return slice(model, token.range);
  };
  const lines: string[] = [];
  statement.links.forEach((link, index) => {
    const starts = statement.groups[index].nodes;
    const ends = statement.groups[index + 1].nodes;
    for (const start of starts) {
      for (const end of ends) {
        // An id in the source belongs to one edge of the bundle only.
        const named =
          link.id && start === starts[starts.length - 1] && end === ends[0];
        const arrow =
          link.id && !named
            ? slice(model, link.range).slice(link.id.length + 1)
            : slice(model, link.range);
        lines.push(`${write(start)} ${arrow} ${write(end)}`);
      }
    }
  });
  const indent = indentAt(model.code, statement.range.from);
  const code = applyEdits(model.code, [
    { ...statement.range, insert: lines.join(newlineOf(model.code) + indent) },
  ]);
  return parseFlowchart(code);
}

function linkOf(model: FlowModel, key: string) {
  const found = model.edges.find((edge) => edge.key === key);
  if (!found) return null;
  const single = unbundled(model, found);
  const edge = single?.edges.find((candidate) => candidate.key === key);
  if (!single || !edge) return null;
  return {
    model: single,
    edge,
    link: chainOf(single, edge.statement).links[edge.link],
  };
}

export function setEdgeText(
  model: FlowModel,
  key: string,
  text: string,
): Outcome {
  const found = linkOf(model, key);
  if (!found) return { reason: 'That edge is no longer in the diagram.' };
  const { model: source, link } = found;
  const clean = text.trim();
  const prefix = link.id ? `${link.id}@` : '';

  if (!link.label) {
    if (!clean) return { code: source.code };
    const at = link.range.to;
    return finish(source, [
      { from: at, to: at, insert: `|${encodeLabel(clean)}|` },
    ]);
  }
  if (!clean) {
    return finish(source, [{ ...link.range, insert: prefix + link.plain }]);
  }
  if (link.label.form === 'pipe') {
    return finish(source, [
      {
        ...link.label.range,
        insert: encodeLabel(clean, { quoted: link.label.quoted }),
      },
    ]);
  }
  // `-- text -->` holds plain words only; anything else moves to `-->|…|`.
  const encoded = encodeLabel(clean);
  const fitsInside =
    !encoded.startsWith('"') && !/--|==|\.-|[-=.]$|^[-=.]/.test(encoded);
  return finish(source, [
    fitsInside
      ? { ...link.label.range, insert: encoded }
      : { ...link.range, insert: `${prefix}${link.plain}|${encoded}|` },
  ]);
}

export function setEdgeArrow(
  model: FlowModel,
  key: string,
  arrow: EdgeArrow,
): Outcome {
  const found = linkOf(model, key);
  if (!found) return { reason: 'That edge is no longer in the diagram.' };
  const { model: source, link } = found;
  const label = link.label
    ? `|${encodeLabel(link.label.text, { quoted: link.label.quoted })}|`
    : '';
  return finish(source, [
    {
      ...link.range,
      insert: `${link.id ? `${link.id}@` : ''}${EDGE_ARROWS[arrow]}${label}`,
    },
  ]);
}

/** Which of the offered arrows an edge is drawn with, if any of them. */
export function arrowOf(plain: string): EdgeArrow | null {
  const found = (Object.keys(EDGE_ARROWS) as EdgeArrow[]).find(
    (arrow) => EDGE_ARROWS[arrow] === plain,
  );
  return found ?? null;
}

// --- Deleting ---------------------------------------------------------------------------

interface Piece {
  /** What is written out for it. */
  text: string;
  /** The node tokens it contains. */
  tokens: FlowNodeToken[];
}

/**
 * Takes nodes and edges out of the diagram.
 *
 * A statement that loses a node or an edge is rewritten around the gap:
 * `A --> B --> C` without `B` is `A` and `C`; without the first edge it is
 * `A` and `B --> C`. A node left standing alone keeps its line only if that
 * line says something (a label, a class, membership of a subgraph) or is the
 * only place the node is mentioned at all.
 */
export function remove(
  model: FlowModel,
  nodeIds: ReadonlySet<string>,
  edgeKeys: ReadonlySet<string>,
): Outcome {
  const gone = (edge: FlowEdge) =>
    edgeKeys.has(edge.key) || nodeIds.has(edge.from) || nodeIds.has(edge.to);
  const goneEdges = model.edges.filter(gone);
  if (nodeIds.size === 0 && goneEdges.length === 0) return { code: model.code };

  const edits: TextEdit[] = [];
  /** Statements that change, with the pieces each is rewritten as. */
  const rewritten = new Map<ChainStatement, Piece[]>();
  /** How often each node is still written once the change is made. */
  const mentions = new Map<string, number>();
  const mention = (token: FlowNodeToken) =>
    mentions.set(token.id, (mentions.get(token.id) ?? 0) + 1);
  /** Bare ids left over, which stay only if nothing else names the node. */
  const loose: Array<{ statement: ChainStatement; token: FlowNodeToken }> = [];

  const chains = model.statements.filter(
    (statement): statement is ChainStatement => statement.type === 'chain',
  );
  for (const statement of chains) {
    const edges = model.edges.filter(
      (edge) => edge.statement === statement.index,
    );
    const touched =
      edges.some(gone) ||
      statement.groups.some((group) =>
        group.nodes.some((token) => nodeIds.has(token.id)),
      );
    if (!touched) {
      statement.groups.forEach((group) => group.nodes.forEach(mention));
      continue;
    }

    const kept = statement.groups.map((group) =>
      group.nodes.filter((token) => !nodeIds.has(token.id)),
    );
    // What becomes of each link: stays whole, goes, or loses some edges.
    const fate = statement.links.map((_link, index) => {
      const mine = edges.filter((edge) => edge.link === index);
      const lost = mine.filter(gone).length;
      const possible = kept[index].length * kept[index + 1].length;
      if (possible === 0) return 'gone' as const;
      // Every edge between the nodes that stay is still there.
      return mine.length - lost === possible
        ? ('whole' as const)
        : ('some' as const);
    });

    const pieces: Piece[] = [];
    const placed = new Set<FlowNodeToken>();
    const write = (token: FlowNodeToken) => {
      if (placed.has(token)) return token.id;
      placed.add(token);
      return slice(model, token.range);
    };
    /** Groups that are written out, as they stand, with a link that stays. */
    const inChain = (group: number) =>
      fate[group - 1] === 'whole' || fate[group] === 'whole';
    const groupText = (index: number) =>
      kept[index].length === statement.groups[index].nodes.length
        ? (kept[index].forEach((token) => placed.add(token)),
          slice(model, statement.groups[index].range))
        : kept[index].map(write).join(' & ');

    for (let index = 0; index < statement.links.length; ) {
      if (fate[index] === 'whole') {
        // A run of links that stay: one chain, spaced as it was.
        let last = index;
        while (fate[last + 1] === 'whole') last++;
        let text = '';
        const tokens: FlowNodeToken[] = [];
        for (let group = index; group <= last + 1; group++) {
          text += groupText(group);
          tokens.push(...kept[group]);
          if (group <= last) {
            text += model.code.slice(
              statement.groups[group].range.to,
              statement.groups[group + 1].range.from,
            );
          }
        }
        pieces.push({ text, tokens });
        index = last + 1;
      } else {
        if (fate[index] === 'some') {
          // Only some of a bundle's edges remain: each gets its own line.
          const link = statement.links[index];
          for (const edge of edges) {
            if (edge.link !== index || gone(edge)) continue;
            const from = kept[index].find((token) => token.id === edge.from);
            const to = kept[index + 1].find((token) => token.id === edge.to);
            if (!from || !to) continue;
            const arrow =
              link.id && edge.key !== link.id
                ? slice(model, link.range).slice(link.id.length + 1)
                : slice(model, link.range);
            // A node's label is written where its chain is, if it has one.
            const start = inChain(index) ? from.id : write(from);
            const end = inChain(index + 1) ? to.id : write(to);
            pieces.push({
              text: `${start} ${arrow} ${end}`,
              tokens: [from, to],
            });
          }
        }
        index++;
      }
    }
    // Nodes of this statement that are in none of the pieces.
    for (const token of kept.flat()) {
      if (placed.has(token)) continue;
      placed.add(token);
      const says = token.shape || token.data || token.classRange;
      if (says || statement.scope !== null) {
        pieces.push({ text: slice(model, token.range), tokens: [token] });
      } else {
        loose.push({ statement, token });
      }
    }
    pieces.forEach((piece) => piece.tokens.forEach(mention));
    rewritten.set(statement, pieces);
  }

  // A node nothing else names keeps one bare line, so it does not vanish.
  for (const { statement, token } of loose) {
    if ((mentions.get(token.id) ?? 0) > 0) continue;
    mention(token);
    rewritten.get(statement)?.push({ text: token.id, tokens: [token] });
  }

  const newline = newlineOf(model.code);
  for (const [statement, pieces] of rewritten) {
    if (pieces.length === 0) {
      edits.push(drop(model, statement.range));
      continue;
    }
    // In the order the nodes were written in.
    const first = (piece: Piece) =>
      Math.min(...piece.tokens.map((token) => token.range.from));
    pieces.sort((a, b) => first(a) - first(b));
    const indent = indentAt(model.code, statement.range.from);
    edits.push({
      ...statement.range,
      insert: pieces.map((piece) => piece.text).join(newline + indent),
    });
  }

  // Statements that name what is gone.
  const lostIndices = goneEdges.map((edge) => edge.index);
  for (const statement of model.statements) {
    if (statement.type === 'nodes') {
      const stay = statement.ids.filter((entry) => !nodeIds.has(entry.id));
      if (stay.length === statement.ids.length) continue;
      if (stay.length === 0) {
        edits.push(drop(model, statement.range));
      } else {
        const first = statement.ids[0].range.from;
        const last = statement.ids[statement.ids.length - 1].range.to;
        edits.push({
          from: first,
          to: last,
          insert: stay.map((entry) => entry.id).join(','),
        });
      }
    } else if (statement.type === 'linkStyle' && lostIndices.length > 0) {
      // `linkStyle 3` means the fourth edge: the numbers move up.
      if (statement.indices.length === 0) continue;
      const stay = statement.indices
        .filter((entry) => !lostIndices.includes(entry.index))
        .map(
          (entry) =>
            entry.index -
            lostIndices.filter((index) => index < entry.index).length,
        );
      if (stay.length === 0) {
        edits.push(drop(model, statement.range));
      } else {
        edits.push({
          from: statement.indices[0].range.from,
          to: statement.indices[statement.indices.length - 1].range.to,
          insert: stay.join(','),
        });
      }
    }
  }
  return finish(model, edits);
}

// --- Groups (subgraphs) ------------------------------------------------------------------

export function group(
  model: FlowModel,
  nodeIds: readonly string[],
  title = NEW_GROUP_TEXT,
): Outcome & { id?: string } {
  const nodes = nodeIds.map((id) => model.nodes.get(id));
  if (nodes.length === 0 || nodes.some((node) => !node)) {
    return { reason: 'Select the nodes to group first.' };
  }
  const parents = new Set(nodes.map((node) => node?.group ?? null));
  if (parents.size > 1) {
    return {
      reason:
        'These nodes are in different groups. Ungroup them first, or pick nodes from one group.',
    };
  }
  const [parent] = parents;
  const id = nextGroupId(model);
  const unit = indentUnit(model);
  const lines = (indent: string) => [
    `${indent}subgraph ${id} [${encodeLabel(title.trim() || NEW_GROUP_TEXT)}]`,
    ...nodeIds.map((node) => `${indent}${unit}${node}`),
    `${indent}end`,
  ];

  let edit: TextEdit;
  if (parent === null) {
    edit = insertLinesAfter(
      model.code,
      anchor(model),
      lines(bodyIndent(model)),
    );
  } else {
    // Inside the group they are in already, just before its `end`: the new
    // group is then closed first, which is what makes the nodes its own.
    const outer = model.subgraphs[parent];
    const close = model.statements[outer.close as number];
    const open = model.statements[outer.open];
    const at = lineStart(model.code, close.range.from);
    const indent = indentAt(model.code, open.range.from) + unit;
    edit = {
      from: at,
      to: at,
      insert: lines(indent)
        .map((line) => line + newlineOf(model.code))
        .join(''),
    };
  }
  const outcome = finish(model, [edit]);
  return 'code' in outcome ? { ...outcome, id } : outcome;
}

/** The subgraphs written inside this one, at any depth. */
function descendants(model: FlowModel, index: number): FlowSubgraph[] {
  return model.subgraphs.filter((candidate) => {
    for (
      let parent = candidate.parent;
      parent !== null;
      parent = model.subgraphs[parent].parent
    ) {
      if (parent === index) return true;
    }
    return false;
  });
}

/**
 * Takes the `subgraph … end` around what is inside away, and moves the
 * inside out by one step of indentation.
 */
function unwrap(model: FlowModel, indices: readonly number[]): TextEdit[] {
  const { code } = model;
  /** Lines that go entirely, by where they start. */
  const dropped = new Map<number, TextEdit>();
  const dropLine = (range: Range) => {
    dropped.set(lineStart(code, range.from), drop(model, range));
  };
  /** How much indentation each remaining line gives up. */
  const outdent = new Map<number, number>();

  for (const index of indices) {
    const subgraph = model.subgraphs[index];
    if (subgraph.close === null) continue;
    const open = model.statements[subgraph.open];
    const close = model.statements[subgraph.close];
    dropLine(open.range);
    dropLine(close.range);

    for (const statement of model.statements) {
      if (statement.scope !== index) continue;
      // `direction` belonged to the subgraph; so did lines that only said
      // "this node is in here".
      const onlyNamesNode =
        statement.type === 'chain' &&
        statement.links.length === 0 &&
        statement.groups[0].nodes.every(
          (token) =>
            !token.shape &&
            !token.data &&
            !token.classRange &&
            (model.nodes.get(token.id)?.tokens.length ?? 0) > 1,
        );
      if (
        onlyNamesNode ||
        (statement.type === 'plain' && statement.keyword === 'direction')
      ) {
        dropLine(statement.range);
      }
    }

    // Everything between the two lines moves out as far as it was moved in.
    const outer = indentAt(code, open.range.from).length;
    const lines: number[] = [];
    for (
      let line = nextLineStart(code, open.range.to);
      line < lineStart(code, close.range.from);
      line = nextLineStart(code, line)
    ) {
      if (code.slice(line, lineEnd(code, line)).trim()) lines.push(line);
    }
    const inner = Math.min(...lines.map((line) => indentAt(code, line).length));
    if (lines.length === 0 || inner <= outer) continue;
    for (const line of lines) {
      outdent.set(line, (outdent.get(line) ?? 0) + (inner - outer));
    }
  }

  const edits = [...dropped.values()];
  for (const [line, amount] of outdent) {
    if (dropped.has(line)) continue;
    const width = Math.min(amount, indentAt(code, line).length);
    edits.push({ from: line, to: line + width, insert: '' });
  }
  return edits;
}

function subgraphOf(model: FlowModel, id: string): FlowSubgraph | undefined {
  return model.subgraphs.find(
    (subgraph) => subgraph.id === id && subgraph.close !== null,
  );
}

/** Dissolves a group; what was in it stays. */
export function ungroup(model: FlowModel, id: string): Outcome {
  const subgraph = subgraphOf(model, id);
  if (!subgraph) return { reason: 'That group is no longer in the diagram.' };
  return finish(model, unwrap(model, [subgraph.index]));
}

/** Deletes groups with everything in them, along with other nodes and edges. */
export function removeAll(
  model: FlowModel,
  nodeIds: readonly string[],
  edgeKeys: readonly string[],
  groupIds: readonly string[],
): Outcome {
  const nodes = new Set(nodeIds);
  const shells: number[] = [];
  for (const id of groupIds) {
    const subgraph = subgraphOf(model, id);
    if (!subgraph) continue;
    for (const inside of [subgraph, ...descendants(model, subgraph.index)]) {
      shells.push(inside.index);
      inside.members.forEach((member) => nodes.add(member));
    }
  }
  const emptied = remove(model, nodes, new Set(edgeKeys));
  if (!('code' in emptied)) return emptied;
  // The nodes are gone; now the frames around where they were. (Deleting
  // nodes neither adds nor removes subgraphs: they are where they were.)
  const next = parseFlowchart(emptied.code);
  if (!next) {
    return { reason: 'That change could not be written into the code.' };
  }
  // A subgraph that has just lost the last thing in it is not drawn any
  // more: its frame goes from the source as it went from the drawing.
  for (const subgraph of next.subgraphs) {
    if (
      subgraph.owns.length === 0 &&
      model.subgraphs[subgraph.index].owns.length > 0
    ) {
      shells.push(subgraph.index);
    }
  }
  if (shells.length === 0) return emptied;
  return finish(next, unwrap(next, [...new Set(shells)]));
}

export function setGroupText(
  model: FlowModel,
  id: string,
  text: string,
): Outcome & { id?: string } {
  const subgraph = subgraphOf(model, id);
  if (!subgraph) return { reason: 'That group is no longer in the diagram.' };
  if (!text.trim()) return { reason: 'A group needs a title.' };

  if (subgraph.form === 'bracket' && subgraph.titleLabel) {
    return {
      ...finish(model, [
        {
          ...subgraph.titleLabel.range,
          insert: encodeLabel(text, { quoted: subgraph.titleLabel.quoted }),
        },
      ]),
      id,
    };
  }
  // `subgraph Title` and `subgraph "Title"` make the title the id as well
  // (when it is one word), which a new title must not silently change — or
  // turn into the id of a node. So the id is written out: `id [Title]`.
  const explicit = subgraph.idRange ? subgraph.id : nextGroupId(model);
  const open = model.statements[subgraph.open];
  const outcome = finish(model, [
    { ...open.range, insert: `subgraph ${explicit} [${encodeLabel(text)}]` },
  ]);
  return 'code' in outcome ? { ...outcome, id: explicit } : outcome;
}
