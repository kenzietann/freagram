/**
 * Where somebody has moved things by hand.
 *
 * Mermaid lays a diagram out by itself and has no way to write where a node
 * goes. What has been moved is kept in the source all the same, on one
 * comment line that Mermaid (and any other tool) ignores:
 *
 *     %% freagram:layout {"nodes":{"web":[120,-40]},"edges":{"L_a_b_0":[0,30]}}
 *
 * Each entry is how far a thing is from where Mermaid put it, so that a
 * moved node keeps its place next to the others when the diagram grows.
 * Being part of the source, a move is saved, versioned, undone and shared
 * live like any other change.
 */

/** How far something is from where Mermaid drew it, in diagram pixels. */
export type Offset = readonly [x: number, y: number];

export interface DiagramLayout {
  /** By node id. */
  nodes: Readonly<Record<string, Offset>>;
  /** By edge id (`L_a_b_0`): where the middle of the line is pulled to. */
  edges: Readonly<Record<string, Offset>>;
}

export const EMPTY_LAYOUT: DiagramLayout = { nodes: {}, edges: {} };

const MARK = '%% freagram:layout ';
const LINE = /^[ \t]*%% freagram:layout ([^\n]*)$/gm;
/** Further than this is a mistake, not a move. */
const FURTHEST = 100_000;
/** Never more entries than this, whatever the line says. */
const MOST = 2000;

function cleanOffsets(value: unknown): Record<string, Offset> {
  const clean: Record<string, Offset> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return clean;
  let count = 0;
  for (const [id, offset] of Object.entries(value)) {
    if (count >= MOST) break;
    if (
      !id ||
      id.length > 256 ||
      !Array.isArray(offset) ||
      offset.length !== 2 ||
      !offset.every(
        (n) =>
          typeof n === 'number' &&
          Number.isFinite(n) &&
          Math.abs(n) <= FURTHEST,
      )
    ) {
      continue;
    }
    clean[id] = [offset[0], offset[1]];
    count++;
  }
  return clean;
}

/** What the source says has been moved. Nothing, if it says nothing (or nonsense). */
export function readLayout(code: string): DiagramLayout {
  let last: string | null = null;
  for (const match of code.matchAll(LINE)) last = match[1];
  if (last === null) return EMPTY_LAYOUT;
  try {
    const parsed = JSON.parse(last) as { nodes?: unknown; edges?: unknown };
    return {
      nodes: cleanOffsets(parsed?.nodes),
      edges: cleanOffsets(parsed?.edges),
    };
  } catch {
    return EMPTY_LAYOUT;
  }
}

export function isEmptyLayout(layout: DiagramLayout): boolean {
  return (
    Object.keys(layout.nodes).length === 0 &&
    Object.keys(layout.edges).length === 0
  );
}

function rounded(
  offsets: Readonly<Record<string, Offset>>,
): Record<string, Offset> {
  const result: Record<string, Offset> = {};
  for (const [id, [x, y]] of Object.entries(offsets)) {
    const offset: Offset = [Math.round(x), Math.round(y)];
    if (offset[0] !== 0 || offset[1] !== 0) result[id] = offset;
  }
  return result;
}

/**
 * The source with `layout` written into it: on the line that held the old
 * one, or on a new last line. No line at all when nothing is moved.
 */
export function writeLayout(code: string, layout: DiagramLayout): string {
  const nodes = rounded(layout.nodes);
  const edges = rounded(layout.edges);
  const data: {
    nodes?: Record<string, Offset>;
    edges?: Record<string, Offset>;
  } = {};
  if (Object.keys(nodes).length) data.nodes = nodes;
  if (Object.keys(edges).length) data.edges = edges;
  const line = Object.keys(data).length ? MARK + JSON.stringify(data) : null;

  let placed = false;
  const lines = code.split('\n');
  const kept: string[] = [];
  for (const each of lines) {
    if (/^[ \t]*%% freagram:layout /.test(each)) {
      if (line && !placed) kept.push(line);
      placed = true;
      continue;
    }
    kept.push(each);
  }
  if (placed || !line) return kept.join('\n');
  // A new last line, after the last line that says something.
  const ending = code.endsWith('\n') ? '\n' : '';
  return `${code.replace(/\s+$/, '')}\n${line}${ending}`;
}
