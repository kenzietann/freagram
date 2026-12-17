import {
  type DiagramLayout,
  type FlowModel,
  type Offset,
  isEmptyLayout,
  parseFlowchart,
} from '@freagram/diagram-edit';

/**
 * Puts what somebody moved by hand where they put it, in a flowchart that
 * Mermaid has drawn: the nodes, the lines between them (re-routed so that
 * they stay attached), their labels and the boxes of the subgraphs around
 * them.
 *
 * It works on the drawing in place and can be run on it again and again,
 * with another layout each time — while something is being dragged, at
 * every move of the pointer. What Mermaid drew is kept on the elements, and
 * every run starts again from that.
 *
 * Everything here depends on how Mermaid writes a flowchart (one `g.root`
 * holding `g.clusters`, `g.edgePaths`, `g.edgeLabels` and `g.nodes`); the
 * renderer's end-to-end tests check it against real output.
 */

interface Point {
  x: number;
  y: number;
}
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Room left around what was moved, when the drawing grows to hold it. */
const MARGIN = 12;
/** Room between a label and the line it interrupts. */
const LABEL_GAP = 3;
const NONE = '\u0000';

// --- Keeping what Mermaid drew -----------------------------------------------------------
function set(element: Element, name: string, value: string): void {
  const saved = element.getAttribute('data-fg-saved')?.split(',') ?? [];
  if (!saved.includes(name)) {
    element.setAttribute(
      `data-fg-was-${name.toLowerCase()}`,
      element.getAttribute(name) ?? NONE,
    );
    element.setAttribute('data-fg-saved', [...saved, name].join(','));
  }
  element.setAttribute(name, value);
}

/** Back to the drawing as Mermaid made it. */
function restore(svg: SVGSVGElement): void {
  const changed = [
    ...(svg.hasAttribute('data-fg-saved') ? [svg] : []),
    ...svg.querySelectorAll('[data-fg-saved]'),
  ];
  for (const element of changed) {
    for (const name of element.getAttribute('data-fg-saved')?.split(',') ??
      []) {
      const key = `data-fg-was-${name.toLowerCase()}`;
      const was = element.getAttribute(key);
      if (was === null || was === NONE) element.removeAttribute(name);
      else element.setAttribute(name, was);
      element.removeAttribute(key);
    }
    element.removeAttribute('data-fg-saved');
  }
}

// --- Reading the drawing ------------------------------------------------------------------
function translation(element: Element): Point {
  const match =
    /translate\(\s*(-?[\d.]+(?:e[-+]?\d+)?)[\s,]+(-?[\d.]+(?:e[-+]?\d+)?)\s*\)/i.exec(
      element.getAttribute('transform') ?? '',
    );
  return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 0, y: 0 };
}

function translate(element: Element, by: Point): void {
  if (by.x === 0 && by.y === 0) return;
  const at = translation(element);
  set(element, 'transform', `translate(${at.x + by.x}, ${at.y + by.y})`);
}

function number(element: Element | null, name: string): number {
  return Number(element?.getAttribute(name) ?? 0) || 0;
}

/** An element's own box (before its transform), if the browser can say. */
function ownBox(element: Element): Box | null {
  const graphic = element as SVGGraphicsElement;
  if (typeof graphic.getBBox !== 'function') return null;
  try {
    const box = graphic.getBBox();
    return box.width || box.height
      ? { x: box.x, y: box.y, width: box.width, height: box.height }
      : null;
  } catch {
    return null;
  }
}

function numbers(text: string): number[] {
  return (text.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
}

function edgePoints(path: Element): Point[] {
  try {
    const points = JSON.parse(atob(path.getAttribute('data-points') ?? ''));
    return Array.isArray(points) &&
      points.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
      ? points
      : [];
  } catch {
    return [];
  }
}

/** Mermaid prefixes the ids it writes with the id of the drawing. */
function ownId(svg: SVGSVGElement, element: Element): string {
  const id = element.getAttribute('id') ?? '';
  const prefix = `${svg.getAttribute('id') ?? ''}-`;
  return prefix.length > 1 && id.startsWith(prefix)
    ? id.slice(prefix.length)
    : id;
}

// --- Geometry --------------------------------------------------------------------------------
const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const times = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);
const point = ([x, y]: Offset | undefined = [0, 0]): Point => ({ x, y });
const centre = (box: Box): Point => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});
/** How far a box went, or null if it also changed size. */
const shiftOf = (was: Box, now: Box): Point | null =>
  was.width === now.width && was.height === now.height
    ? { x: now.x - was.x, y: now.y - was.y }
    : null;
const moved = (box: Box, by: Point): Box => ({
  ...box,
  x: box.x + by.x,
  y: box.y + by.y,
});

function union(boxes: Box[]): Box | null {
  return boxes.length === 0 ? null : cover(boxes[0], ...boxes.slice(1));
}

/** The smallest box around all of them. */
function cover(first: Box, ...boxes: Box[]): Box {
  boxes = [first, ...boxes];
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Where a line leaves a node towards `toward`: the middle of the side that
 * faces it, and the direction straight out of that side.
 */
function port(box: Box, toward: Point): { at: Point; out: Point } {
  const c = centre(box);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (Math.abs(dy) * box.width >= Math.abs(dx) * box.height) {
    const side = dy >= 0 ? 1 : -1;
    return {
      at: { x: c.x, y: c.y + (side * box.height) / 2 },
      out: { x: 0, y: side },
    };
  }
  const side = dx >= 0 ? 1 : -1;
  return {
    at: { x: c.x + (side * box.width) / 2, y: c.y },
    out: { x: side, y: 0 },
  };
}

type Cubic = [Point, Point, Point, Point];

function at(curve: Cubic, t: number): Point {
  const [a, b, c, d] = curve;
  const u = 1 - t;
  return {
    x:
      u * u * u * a.x +
      3 * u * u * t * b.x +
      3 * u * t * t * c.x +
      t * t * t * d.x,
    y:
      u * u * u * a.y +
      3 * u * u * t * b.y +
      3 * u * t * t * c.y +
      t * t * t * d.y,
  };
}

function lengthOf(curves: Cubic[]): number {
  let total = 0;
  for (const curve of curves) {
    let previous = curve[0];
    for (let step = 1; step <= 24; step++) {
      const next = at(curve, step / 24);
      total += distance(previous, next);
      previous = next;
    }
  }
  return total;
}

/** The point halfway along a line drawn through `points`. */
function halfway(points: Point[]): Point | null {
  if (points.length === 0) return null;
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += distance(points[i - 1], points[i]);
  let left = total / 2;
  for (let i = 1; i < points.length; i++) {
    const step = distance(points[i - 1], points[i]);
    if (step >= left && step > 0) {
      const k = left / step;
      return {
        x: points[i - 1].x + (points[i].x - points[i - 1].x) * k,
        y: points[i - 1].y + (points[i].y - points[i - 1].y) * k,
      };
    }
    left -= step;
  }
  return points[0];
}

const fixed = (n: number): string => String(Math.round(n * 100) / 100);
const xy = (p: Point): string => `${fixed(p.x)},${fixed(p.y)}`;

// --- Nodes, lines, subgraphs ----------------------------------------------------------------
interface DrawnNode {
  element: Element;
  /** Where Mermaid put it, in the drawing. */
  box: Box;
  by: Point;
}

/**
 * A new line from one node to another. Through `through`, if the line
 * itself has been pulled somewhere.
 */
function route(
  from: Box,
  to: Box,
  through: Point | null,
  trim: { start: number; end: number },
): { curves: Cubic[]; middle: Point } {
  const start = port(from, through ?? centre(to));
  const end = port(to, through ?? centre(from));
  const a = plus(start.at, times(start.out, trim.start));
  const b = plus(end.at, times(end.out, trim.end));
  if (!through) {
    const reach = Math.max(16, distance(a, b) / 2.5);
    const curve: Cubic = [
      a,
      plus(a, times(start.out, reach)),
      plus(b, times(end.out, reach)),
      b,
    ];
    return { curves: [curve], middle: at(curve, 0.5) };
  }
  // Out of each end only as far as the bend lies that way, so that a line
  // pulled sideways between two close nodes bulges instead of looping.
  const reach = (from: Point, out: Point) =>
    Math.min(
      Math.max(8, (through.x - from.x) * out.x + (through.y - from.y) * out.y),
      Math.max(8, distance(from, through) / 2),
    );
  // Through the bend in the direction from one end to the other.
  const handle = times({ x: b.x - a.x, y: b.y - a.y }, 0.25);
  const first: Cubic = [
    a,
    plus(a, times(start.out, reach(a, start.out))),
    plus(through, times(handle, -1)),
    through,
  ];
  const second: Cubic = [
    through,
    plus(through, handle),
    plus(b, times(end.out, reach(b, end.out))),
    b,
  ];
  return { curves: [first, second], middle: through };
}

function nodeIdOf(svg: SVGSVGElement, element: Element): string | null {
  return /^flowchart-(.+)-\d+$/.exec(ownId(svg, element))?.[1] ?? null;
}

/** Which nodes an edge joins: from the source, or failing that from its id. */
function ends(
  id: string,
  model: FlowModel | null,
  known: (id: string) => boolean,
): { from: string; to: string } | null {
  const edge = model?.edges.find((each) => each.key === id);
  if (edge) return { from: edge.from, to: edge.to };
  const inner = /^L_(.+)_\d+$/.exec(id)?.[1];
  if (!inner) return null;
  for (
    let split = inner.indexOf('_');
    split > 0;
    split = inner.indexOf('_', split + 1)
  ) {
    const from = inner.slice(0, split);
    const to = inner.slice(split + 1);
    if (known(from) && known(to)) return { from, to };
  }
  return null;
}

export interface ArrangeOptions {
  /**
   * Let the drawing grow to hold what was moved out of it (true), or let it
   * show outside it (false, while something is being dragged: the drawing
   * must not shift under the pointer).
   */
  fit?: boolean;
}

/**
 * Moves the nodes and lines of a drawn flowchart by `layout` (see
 * `readLayout`), and keeps every line clear of the labels on it.
 */
export function arrangeFlowchart(
  svg: SVGSVGElement,
  code: string,
  layout: DiagramLayout,
  options: ArrangeOptions = {},
): void {
  // While dragging, the drawing keeps the size it was shown at.
  const shown = options.fit === false ? svg.getAttribute('viewBox') : null;
  restore(svg);
  if (shown) set(svg, 'viewBox', shown);
  if (!isEmptyLayout(layout))
    moveThings(svg, code, layout, options.fit ?? true);
  svg.style.overflow = options.fit === false ? 'visible' : '';
  clearLabels(svg);
}

function moveThings(
  svg: SVGSVGElement,
  code: string,
  layout: DiagramLayout,
  fit: boolean,
): void {
  const model = parseFlowchart(code);
  const grown: Box[] = [];

  const nodes = new Map<string, DrawnNode>();
  for (const element of svg.querySelectorAll('g.node')) {
    const id = nodeIdOf(svg, element);
    if (!id) continue;
    const place = translation(element);
    const own = ownBox(element) ?? {
      x: number(element.querySelector('rect'), 'x'),
      y: number(element.querySelector('rect'), 'y'),
      width: number(element.querySelector('rect'), 'width'),
      height: number(element.querySelector('rect'), 'height'),
    };
    const box = moved(own, place);
    const by = point(layout.nodes[id]);
    nodes.set(id, { element, box, by });
    if (by.x || by.y) {
      translate(element, by);
      grown.push(moved(box, by));
    }
  }

  // The boxes of the subgraphs, before the lines: a line may end on one.
  const frames = growSubgraphs(svg, model, nodes, grown);
  const endOf = (id: string): { was: Box; now: Box } | null => {
    const node = nodes.get(id);
    if (node) return { was: node.box, now: moved(node.box, node.by) };
    return frames.get(id) ?? null;
  };

  // The lines, and the labels on them.
  const labels = new Map<string, Element>();
  for (const label of svg.querySelectorAll('g.edgeLabel [data-id]')) {
    const holder = label.closest('g.edgeLabel');
    if (holder) labels.set(label.getAttribute('data-id') ?? '', holder);
  }
  for (const path of svg.querySelectorAll('path[data-edge="true"]')) {
    const id = path.getAttribute('data-id');
    const joined = id ? ends(id, model, (each) => !!endOf(each)) : null;
    if (!id || !joined) continue;
    const from = endOf(joined.from);
    const to = endOf(joined.to);
    if (!from || !to) continue;
    const loop = joined.from === joined.to;
    const pulled = layout.edges[id] ? point(layout.edges[id]) : null;
    const label = labels.get(id) ?? null;

    // How far each end went, if it only moved (a subgraph can also grow).
    const fromBy = shiftOf(from.was, from.now);
    const toBy = shiftOf(to.was, to.now);
    const same =
      fromBy !== null &&
      toBy !== null &&
      fromBy.x === toBy.x &&
      fromBy.y === toBy.y;
    if (same && (!pulled || loop)) {
      // The whole line moves as one (both its ends did, or it is a loop).
      const by = plus(
        fromBy,
        loop ? (pulled ?? { x: 0, y: 0 }) : { x: 0, y: 0 },
      );
      if (by.x || by.y) {
        set(path, 'transform', `translate(${by.x}, ${by.y})`);
        if (label) translate(label, by);
      }
      continue;
    }

    const points = edgePoints(path);
    const drawn = numbers(path.getAttribute('d') ?? '');
    const trim = { start: 0, end: 0 };
    if (points.length >= 2 && drawn.length >= 4) {
      trim.start = distance(points[0], { x: drawn[0], y: drawn[1] });
      trim.end = distance(points[points.length - 1], {
        x: drawn[drawn.length - 2],
        y: drawn[drawn.length - 1],
      });
    }
    let through: Point | null = null;
    if (pulled) {
      const middle = halfway(points) ?? centre(cover(from.was, to.was));
      const went = plus(
        minus(centre(from.now), centre(from.was)),
        minus(centre(to.now), centre(to.was)),
      );
      through = plus(plus(middle, times(went, 0.5)), pulled);
    }
    const { curves, middle } = route(from.now, to.now, through, trim);
    set(
      path,
      'd',
      `M${xy(curves[0][0])}` +
        curves.map(([, b, c, d]) => `C${xy(b)} ${xy(c)} ${xy(d)}`).join(''),
    );
    // Mermaid leaves the ends of a line out, for the arrowheads: `0 start
    // length end`, worked out for the line it drew.
    const style = path.getAttribute('style') ?? '';
    const dashes =
      /stroke-dasharray:\s*0[\s,]+([\d.]+)[\s,]+[\d.]+[\s,]+([\d.]+)\s*;/.exec(
        style,
      );
    if (dashes) {
      const head = Number(dashes[1]);
      const tail = Number(dashes[2]);
      const length = lengthOf(curves);
      set(
        path,
        'style',
        style.replace(
          dashes[0],
          `stroke-dasharray: 0 ${head} ${fixed(Math.max(0, length - head - tail))} ${tail};`,
        ),
      );
    }
    for (const curve of curves) {
      const [first, ...rest] = curve.map((p) => ({
        ...p,
        width: 0,
        height: 0,
      }));
      grown.push(cover(first, ...rest));
    }
    if (label) {
      const was = translation(label);
      translate(label, { x: middle.x - was.x, y: middle.y - was.y });
    }
  }

  if (fit && grown.length > 0) {
    const view = numbers(svg.getAttribute('viewBox') ?? '');
    const boxes = grown.map((box) => ({
      x: box.x - MARGIN,
      y: box.y - MARGIN,
      width: box.width + 2 * MARGIN,
      height: box.height + 2 * MARGIN,
    }));
    const all = cover(
      view.length === 4
        ? { x: view[0], y: view[1], width: view[2], height: view[3] }
        : boxes[0],
      ...boxes,
    );
    set(
      svg,
      'viewBox',
      `${fixed(all.x)} ${fixed(all.y)} ${fixed(all.width)} ${fixed(all.height)}`,
    );
  }
}

/** A subgraph's box keeps holding what is in it, wherever that went. */
function growSubgraphs(
  svg: SVGSVGElement,
  model: FlowModel | null,
  nodes: Map<string, DrawnNode>,
  grown: Box[],
): Map<string, { was: Box; now: Box }> {
  const boxes = new Map<string, { was: Box; now: Box }>();
  if (!model) return boxes;
  const depth = (index: number): number => {
    let d = 0;
    for (
      let at = model.subgraphs[index].parent;
      at !== null;
      at = model.subgraphs[at].parent
    )
      d++;
    return d;
  };
  const order = model.subgraphs
    .map((subgraph, index) => ({ subgraph, depth: depth(index) }))
    .sort((a, b) => b.depth - a.depth);
  const clusters = new Map<string, Element>();
  for (const cluster of svg.querySelectorAll('g.cluster')) {
    clusters.set(ownId(svg, cluster), cluster);
  }

  for (const { subgraph } of order) {
    const cluster = clusters.get(subgraph.id);
    const rect = cluster?.querySelector(':scope > rect');
    if (!cluster || !rect) continue;
    const was: Box[] = [];
    const now: Box[] = [];
    for (const id of subgraph.owns) {
      const node = nodes.get(id);
      if (node) {
        was.push(node.box);
        now.push(moved(node.box, node.by));
      }
      const inner = boxes.get(id);
      if (inner) {
        was.push(inner.was);
        now.push(inner.now);
      }
    }
    const before = union(was);
    const after = union(now);
    const frame = {
      x: number(rect, 'x'),
      y: number(rect, 'y'),
      width: number(rect, 'width'),
      height: number(rect, 'height'),
    };
    if (!before || !after) continue;
    const next = {
      x: after.x - (before.x - frame.x),
      y: after.y - (before.y - frame.y),
      width: after.width + (frame.width - before.width),
      height: after.height + (frame.height - before.height),
    };
    boxes.set(subgraph.id, { was: frame, now: next });
    if (
      next.x === frame.x &&
      next.y === frame.y &&
      next.width === frame.width &&
      next.height === frame.height
    ) {
      continue;
    }
    set(rect, 'x', fixed(next.x));
    set(rect, 'y', fixed(next.y));
    set(rect, 'width', fixed(next.width));
    set(rect, 'height', fixed(next.height));
    const title = cluster.querySelector(':scope > .cluster-label');
    if (title) {
      translate(title, {
        x: next.x - frame.x + (next.width - frame.width) / 2,
        y: next.y - frame.y,
      });
    }
    grown.push(next);
  }
  return boxes;
}

// --- Labels on lines ------------------------------------------------------------------------
/**
 * A label on a line has no box of its own behind it (the surface of the
 * canvas shows through): the line stops short of it instead, on either
 * side. Lines are drawn through a mask with a hole where each label is.
 */
export function clearLabels(svg: SVGSVGElement): void {
  const id = `${svg.getAttribute('id') || 'diagram'}-fg-gaps`;
  svg.querySelector(`mask[id="${id}"]`)?.remove();
  const lines = [...svg.querySelectorAll('g.edgePaths')];
  if (lines.length === 0) return;

  const holes: Box[] = [];
  for (const holder of svg.querySelectorAll('g.edgeLabel')) {
    const label = holder.querySelector(':scope > g.label') ?? holder;
    const object = label.querySelector('foreignObject');
    const own =
      (object && {
        x: number(object, 'x'),
        y: number(object, 'y'),
        width: number(object, 'width'),
        height: number(object, 'height'),
      }) ||
      ownBox(label);
    if (!own || own.width <= 0 || own.height <= 0) continue;
    if (!label.textContent?.trim()) continue;
    const place = plus(
      translation(holder),
      label === holder ? { x: 0, y: 0 } : translation(label),
    );
    holes.push({
      x: own.x + place.x - LABEL_GAP,
      y: own.y + place.y - LABEL_GAP,
      width: own.width + 2 * LABEL_GAP,
      height: own.height + 2 * LABEL_GAP,
    });
  }
  // The titles of groups, too: a line that runs through one makes both hard
  // to read, so it stops short of the title and goes on behind it.
  for (const title of svg.querySelectorAll('g.cluster-label')) {
    if (!title.textContent?.trim()) continue;
    const object = title.querySelector('foreignObject');
    const own =
      (object && {
        x: number(object, 'x'),
        y: number(object, 'y'),
        width: number(object, 'width'),
        height: number(object, 'height'),
      }) ||
      ownBox(title);
    if (!own || own.width <= 0 || own.height <= 0) continue;
    const place = translation(title);
    holes.push({
      x: own.x + place.x - LABEL_GAP,
      y: own.y + place.y - LABEL_GAP / 2,
      width: own.width + 2 * LABEL_GAP,
      height: own.height + LABEL_GAP,
    });
  }
  if (holes.length === 0) {
    for (const group of lines) {
      if (group.getAttribute('mask') === `url(#${id})`)
        group.removeAttribute('mask');
    }
    return;
  }

  const ns = 'http://www.w3.org/2000/svg';
  const mask = svg.ownerDocument.createElementNS(ns, 'mask');
  mask.setAttribute('id', id);
  mask.setAttribute('maskUnits', 'userSpaceOnUse');
  for (const [name, value] of Object.entries({
    x: -1e5,
    y: -1e5,
    width: 2e5,
    height: 2e5,
  })) {
    mask.setAttribute(name, String(value));
  }
  const all = svg.ownerDocument.createElementNS(ns, 'rect');
  for (const [name, value] of Object.entries({
    x: -1e5,
    y: -1e5,
    width: 2e5,
    height: 2e5,
  })) {
    all.setAttribute(name, String(value));
  }
  all.setAttribute('fill', 'white');
  mask.appendChild(all);
  for (const hole of holes) {
    const rect = svg.ownerDocument.createElementNS(ns, 'rect');
    rect.setAttribute('x', fixed(hole.x));
    rect.setAttribute('y', fixed(hole.y));
    rect.setAttribute('width', fixed(hole.width));
    rect.setAttribute('height', fixed(hole.height));
    rect.setAttribute('rx', '3');
    rect.setAttribute('fill', 'black');
    mask.appendChild(rect);
  }
  // Next to the lines, in the same coordinates as they are.
  lines[0].parentNode?.insertBefore(mask, lines[0]);
  for (const group of lines) group.setAttribute('mask', `url(#${id})`);
}
