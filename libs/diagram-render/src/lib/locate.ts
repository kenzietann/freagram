import { type ElementRef, refKey } from '@freagram/diagram-edit';
import type { DiagramKind } from '@freagram/shared';

/**
 * Finding the parts of a diagram in the SVG that Mermaid drew of it.
 *
 * The visual editor knows a diagram from its source: "there is a node `A`,
 * an edge from `A` to `B`…" (`@freagram/diagram-edit`). To let somebody
 * click the node, it has to know which of the SVG's elements *is* node `A`.
 * Mermaid does not promise much about its output, so everything that
 * depends on how it happens to write an SVG is kept here, in one place —
 * and checked against real output in the renderer's end-to-end tests.
 */

/** One part of the diagram, as it is drawn. */
export interface LocatedElement {
  ref: ElementRef;
  /** What outlines it: a node's box, an edge's line. */
  shape: SVGGraphicsElement;
  /**
   * Where its text is drawn: usually one element, several where Mermaid
   * draws each line of a text on its own. Empty if it shows no text.
   */
  labels: SVGGraphicsElement[];
  /** Everything a click on which means "this one". */
  parts: Element[];
}

/** Everything a drawing shows that the editor can name. */
export class DiagramIndex {
  private readonly byKey = new Map<string, LocatedElement>();
  private readonly byPart = new Map<Element, LocatedElement>();

  constructor(readonly elements: readonly LocatedElement[]) {
    for (const element of elements) {
      this.byKey.set(refKey(element.ref), element);
      for (const part of element.parts) {
        // The first claim stands: a node's label is the node's, not the
        // group's it happens to be drawn inside.
        if (!this.byPart.has(part)) this.byPart.set(part, element);
      }
    }
  }

  find(ref: ElementRef): LocatedElement | null {
    return this.byKey.get(refKey(ref)) ?? null;
  }

  /** The part of the diagram that `target` (or what it is inside) belongs to. */
  hit(target: Element | null): LocatedElement | null {
    for (let element = target; element; element = element.parentElement) {
      const found = this.byPart.get(element);
      if (found) return found;
    }
    return null;
  }
}

type Locator = (svg: SVGSVGElement) => LocatedElement[];

const graphics = (
  ...elements: Array<Element | null | undefined>
): SVGGraphicsElement[] =>
  elements.filter((element) => !!element) as SVGGraphicsElement[];

/** Mermaid prefixes the ids it writes with the id of the drawing. */
function ownId(svg: SVGSVGElement, element: Element): string {
  const id = element.getAttribute('id') ?? '';
  const prefix = `${svg.getAttribute('id') ?? ''}-`;
  return prefix.length > 1 && id.startsWith(prefix)
    ? id.slice(prefix.length)
    : id;
}

// --- Flowcharts ---------------------------------------------------------------------------
// g.node#<svg>-flowchart-<node id>-<n>        a node
// path[data-edge][data-id="L_a_b_0"]          an edge's line
// g.edgeLabel > g.label[data-id="L_a_b_0"]    …and its label
// g.cluster#<svg>-<subgraph id>               a subgraph

const locateFlowchart: Locator = (svg) => {
  const located: LocatedElement[] = [];

  for (const node of svg.querySelectorAll('g.node')) {
    const match = /^flowchart-(.+)-\d+$/.exec(ownId(svg, node));
    if (!match) continue;
    located.push({
      ref: { type: 'node', id: match[1] },
      shape: node as SVGGraphicsElement,
      labels: graphics(node.querySelector('.label')),
      parts: [node],
    });
  }

  located.push(...locateEdges(svg));

  for (const cluster of svg.querySelectorAll('g.cluster')) {
    const id = ownId(svg, cluster);
    if (!id) continue;
    located.push({
      ref: { type: 'group', id },
      shape: cluster as SVGGraphicsElement,
      labels: graphics(cluster.querySelector('.cluster-label')),
      parts: [cluster],
    });
  }
  return located;
};

/** Lines drawn the way flowcharts draw their edges (ER diagrams too). */
function locateEdges(svg: SVGSVGElement): LocatedElement[] {
  const located: LocatedElement[] = [];
  const labels = new Map<string, Element>();
  for (const label of svg.querySelectorAll('g.edgeLabel [data-id]')) {
    const holder = label.closest('g.edgeLabel');
    if (holder) labels.set(label.getAttribute('data-id') ?? '', holder);
  }
  for (const path of svg.querySelectorAll('path[data-edge="true"]')) {
    const id = path.getAttribute('data-id');
    if (!id) continue;
    const label = labels.get(id) ?? null;
    located.push({
      ref: { type: 'edge', id },
      shape: path as SVGGraphicsElement,
      labels: graphics(label),
      parts: label ? [path, label] : [path],
    });
  }
  return located;
}

// --- Sequence diagrams ----------------------------------------------------------------------
// [data-et="participant"][data-id="<name>"]   a participant's box (or figure)
// [data-et="life-line"][data-id="<name>"]     …and the line below it
// [data-et="message"]                         a message's arrow, in order
// text.messageText (just before the arrow)    …and its words, a line each
// [data-et="note"]                            a note, in order

const locateSequence: Locator = (svg) => {
  const located: LocatedElement[] = [];
  const lifelines = new Map<string, Element>();
  for (const line of svg.querySelectorAll('[data-et="life-line"]')) {
    lifelines.set(line.getAttribute('data-id') ?? '', line);
  }
  const seen = new Set<string>();
  for (const box of svg.querySelectorAll('[data-et="participant"]')) {
    const id = box.getAttribute('data-id');
    // (Drawn twice when participants are mirrored at the bottom.)
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const lifeline = lifelines.get(id);
    located.push({
      ref: { type: 'participant', id },
      shape: box as SVGGraphicsElement,
      labels: graphics(...box.querySelectorAll('text')),
      parts: lifeline ? [box, lifeline] : [box],
    });
  }

  // A message's words are drawn just before its arrow — one element for
  // each line of them.
  [...svg.querySelectorAll('[data-et="message"]')].forEach((line, index) => {
    const texts: Element[] = [];
    for (
      let before = line.previousElementSibling;
      before?.classList.contains('messageText');
      before = before.previousElementSibling
    ) {
      texts.unshift(before);
    }
    located.push({
      ref: { type: 'message', id: String(index) },
      shape: line as SVGGraphicsElement,
      labels: graphics(...texts),
      parts: [line, ...texts],
    });
  });

  [...svg.querySelectorAll('[data-et="note"]')].forEach((note, index) => {
    located.push({
      ref: { type: 'note', id: String(index) },
      shape: note as SVGGraphicsElement,
      labels: graphics(...note.querySelectorAll('text')),
      parts: [note],
    });
  });
  return located;
};

// --- ER diagrams ----------------------------------------------------------------------------
// g.node#<svg>-entity-<name>-<n>              an entity, with its attributes
//   > g.row-rect-odd / g.row-rect-even         …a row for each attribute, in order
//   > g.label.attribute-type / -name / -keys / -comment   …and what each says
// path[data-edge][data-id="id_entity-…_<n>"]  a relationship's line
// g.edgeLabel > g.label[data-id="…"]          …and its label

const locateEr: Locator = (svg) => {
  const located: LocatedElement[] = [];
  for (const node of svg.querySelectorAll('g.node')) {
    const match = /^entity-(.+)-\d+$/u.exec(ownId(svg, node));
    if (!match) continue;
    located.push({
      ref: { type: 'node', id: match[1] },
      shape: node as SVGGraphicsElement,
      labels: graphics(
        node.querySelector('.label.name') ?? node.querySelector('.label'),
      ),
      parts: [node],
    });
    const rows = [...node.children].filter(
      (child) =>
        child.classList.contains('row-rect-odd') ||
        child.classList.contains('row-rect-even'),
    );
    const column = (name: string) => [
      ...node.querySelectorAll(`:scope > .label.attribute-${name}`),
    ];
    const columns = ['type', 'name', 'keys', 'comment'].map(column);
    rows.forEach((row, index) => {
      const labels = columns
        .map((cells) => cells[index])
        .filter((cell): cell is Element => !!cell);
      located.push({
        ref: { type: 'attribute', id: `${match[1]}:${index}` },
        shape: row as SVGGraphicsElement,
        labels: graphics(...labels),
        parts: [row, ...labels],
      });
    });
  }
  located.push(...locateEdges(svg));
  return located;
};

const LOCATORS: Partial<Record<DiagramKind, Locator>> = {
  flowchart: locateFlowchart,
  sequence: locateSequence,
  er: locateEr,
};

/**
 * Finds the parts of a drawn diagram. Null for a kind of diagram nothing is
 * known about.
 */
export function indexDiagram(
  kind: DiagramKind,
  svg: SVGSVGElement,
): DiagramIndex | null {
  const locate = LOCATORS[kind];
  return locate ? new DiagramIndex(locate(svg)) : null;
}

/**
 * Whether a drawing shows exactly the parts the source is said to have:
 * the same nodes, the same edges… If not, the editor's reading of the
 * source and Mermaid's differ, and a click could change the wrong thing.
 */
export function matchesSource(
  index: DiagramIndex,
  refs: readonly ElementRef[],
): boolean {
  const drawn = new Set(index.elements.map((element) => refKey(element.ref)));
  const expected = new Set(refs.map(refKey));
  return (
    drawn.size === expected.size && [...expected].every((key) => drawn.has(key))
  );
}
