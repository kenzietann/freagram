import type { ElementRef } from '../model';
import type { FlowModel, FlowStatement } from './parse';

/**
 * The parts of a big flowchart: its groups (`subgraph … end`), as a tree.
 *
 * A part can be looked at alone — the rest of the drawing fades — or drawn
 * on its own as a small diagram of its own (`partCode`), with what it is
 * connected to outside shown as outlines at its edges.
 */
export interface DiagramPart {
  /** The subgraph's id. */
  id: string;
  title: string;
  /** The part it is drawn inside, if any. */
  parent: string | null;
  /** The parts drawn directly inside it, in the order they are written. */
  children: string[];
  /** How many parts it is inside of. */
  depth: number;
  /** Every node in it, those of the parts inside it included. */
  nodes: string[];
  /** How many lines join it to what is outside it. */
  outside: number;
}

export interface DiagramParts {
  /** Depth first, in the order they are written. */
  parts: DiagramPart[];
  get(id: string): DiagramPart | null;
  /** Whether a node or a subgraph is in a part (or is that part). */
  contains(part: string, id: string): boolean;
  /** The innermost part a node or a subgraph is in, if any. */
  partOf(id: string): string | null;
}

/** The class the outlines of what lies outside a part are drawn with. */
export const OUTSIDE_CLASS = 'fgOutside';

export function flowParts(model: FlowModel): DiagramParts {
  const drawn = model.subgraphs.filter((each) => each.owns.length > 0);
  const byIndex = new Map(model.subgraphs.map((each) => [each.index, each]));
  const ids = new Set(drawn.map((each) => each.id));

  // The drawn part each subgraph or node sits directly inside.
  const parentPart = (index: number | null): string | null => {
    for (let at = index; at !== null; at = byIndex.get(at)?.parent ?? null) {
      const subgraph = byIndex.get(at);
      if (subgraph && ids.has(subgraph.id)) return subgraph.id;
    }
    return null;
  };
  const parentOf = new Map<string, string | null>();
  for (const subgraph of drawn) {
    parentOf.set(subgraph.id, parentPart(subgraph.parent));
  }
  for (const node of model.nodes.values()) {
    if (!ids.has(node.id)) parentOf.set(node.id, parentPart(node.group));
  }

  const ancestors = (id: string): string[] => {
    const chain: string[] = [];
    const seen = new Set<string>();
    for (
      let at = parentOf.get(id) ?? null;
      at !== null && !seen.has(at);
      at = parentOf.get(at) ?? null
    ) {
      seen.add(at);
      chain.push(at);
    }
    return chain;
  };
  const contains = (part: string, id: string): boolean =>
    part === id || ancestors(id).includes(part);

  const parts = new Map<string, DiagramPart>();
  for (const subgraph of drawn) {
    parts.set(subgraph.id, {
      id: subgraph.id,
      title: subgraph.title || subgraph.id,
      parent: parentOf.get(subgraph.id) ?? null,
      children: [],
      depth: ancestors(subgraph.id).length,
      nodes: [],
      outside: 0,
    });
  }
  for (const part of parts.values()) {
    if (part.parent) parts.get(part.parent)?.children.push(part.id);
  }
  for (const node of model.nodes.values()) {
    if (parts.has(node.id)) continue;
    for (const part of ancestors(node.id)) parts.get(part)?.nodes.push(node.id);
  }
  for (const edge of model.edges) {
    for (const part of parts.values()) {
      if (contains(part.id, edge.from) !== contains(part.id, edge.to)) {
        part.outside++;
      }
    }
  }

  const ordered: DiagramPart[] = [];
  const visit = (part: DiagramPart) => {
    ordered.push(part);
    for (const child of part.children) {
      const found = parts.get(child);
      if (found) visit(found);
    }
  };
  for (const part of parts.values()) if (!part.parent) visit(part);

  return {
    parts: ordered,
    get: (id) => parts.get(id) ?? null,
    contains,
    partOf: (id) => (parts.has(id) ? id : (parentOf.get(id) ?? null)),
  };
}

/**
 * The part a click on a drawn element means: the innermost part of a node
 * or a group; for a line, the innermost part both its ends are in, else the
 * part it starts from (or ends in). Null if it is in none.
 */
export function partAt(
  model: FlowModel,
  all: DiagramParts,
  ref: ElementRef,
): string | null {
  if (ref.type === 'node' || ref.type === 'group') return all.partOf(ref.id);
  if (ref.type !== 'edge') return null;
  const edge = model.edges.find((each) => each.key === ref.id);
  if (!edge) return null;
  for (let at = all.partOf(edge.from); at; at = all.get(at)?.parent ?? null) {
    if (all.contains(at, edge.to)) return at;
  }
  return all.partOf(edge.from) ?? all.partOf(edge.to);
}

/**
 * Mermaid source that draws one part on its own: its nodes, the parts inside
 * it and the lines between them, as written. What it is joined to outside
 * is drawn as an outline (`OUTSIDE_CLASS`) at the other end of each line.
 * Null if there is no such part.
 */
export function partCode(model: FlowModel, partId: string): string | null {
  const all = flowParts(model);
  const part = all.get(partId);
  if (!part) return null;
  const { code } = model;
  const text = (range: { from: number; to: number }) =>
    code.slice(range.from, range.to);
  const inside = (id: string) => all.contains(partId, id);
  const statement = (index: number): FlowStatement | undefined =>
    model.statements[index];

  const lines: string[] = [];
  // Front matter and `%%{init}%%` come before the header, and still apply.
  const before = code.slice(0, model.header.from).trim();
  if (before) lines.push(before);
  lines.push(text(model.header));

  const subgraphOf = new Map(model.subgraphs.map((each) => [each.id, each]));
  const emitPart = (id: string, indent: string) => {
    const subgraph = subgraphOf.get(id);
    if (!subgraph) return;
    const open = statement(subgraph.open);
    lines.push(indent + (open ? text(open.range) : `subgraph ${id}`));
    for (const each of model.statements) {
      if (
        each.type === 'plain' &&
        each.keyword === 'direction' &&
        each.scope === subgraph.index
      ) {
        lines.push(`${indent}  ${text(each.range)}`);
      }
    }
    for (const node of model.nodes.values()) {
      if (subgraphOf.has(node.id) || node.group !== subgraph.index) continue;
      lines.push(
        `${indent}  ${node.defining ? text(node.defining.range) : node.id}`,
      );
    }
    for (const child of all.get(id)?.children ?? []) {
      emitPart(child, `${indent}  `);
    }
    lines.push(`${indent}end`);
  };
  emitPart(partId, '');

  // What lies outside, as outlines.
  const outside = new Set<string>();
  const joins: string[] = [];
  for (const edge of model.edges) {
    const from = inside(edge.from);
    const to = inside(edge.to);
    if (!from && !to) continue;
    if (!from) outside.add(edge.from);
    if (!to) outside.add(edge.to);
    const chain = statement(edge.statement);
    const link = chain?.type === 'chain' ? chain.links[edge.link] : undefined;
    // An id given to a link (`e1@-->`) is only allowed once.
    const arrow = link ? text(link.range).replace(/^[^\s@"]+@/, '') : '-->';
    joins.push(`${edge.from} ${arrow} ${edge.to}`);
  }
  for (const id of outside) {
    const title = model.nodes.get(id)?.text ?? subgraphOf.get(id)?.title ?? id;
    lines.push(`${id}["${title.replace(/"/g, '#quot;')}"]:::${OUTSIDE_CLASS}`);
  }
  lines.push(...joins);

  // Styles that still have something to apply to.
  for (const each of model.statements) {
    if (each.type === 'plain' && each.keyword === 'classDef') {
      lines.push(text(each.range));
    } else if (
      each.type === 'nodes' &&
      each.keyword !== 'click' &&
      each.ids.every(({ id }) => inside(id))
    ) {
      lines.push(text(each.range));
    }
  }
  lines.push(
    `classDef ${OUTSIDE_CLASS} fill:none,stroke-dasharray:5 4,opacity:0.75`,
  );
  return `${lines.join('\n')}\n`;
}
