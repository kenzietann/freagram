import type { DiagramParts, FlowModel } from '@freagram/diagram-edit';
import type { DiagramIndex } from './locate';

/**
 * Looking at one part of a big flowchart while the rest of it fades.
 *
 * Every drawn element gets a role, written as `data-fg-part` on what draws
 * it; the page's stylesheet does the fading (see `_parts.scss`), so the
 * drawing itself is untouched and an export never carries any of it.
 *
 * - focus: the part's own frame
 * - in:    what is in the part
 * - near:  what a line joins it to, and that line
 * - out:   everything else
 */
export type PartRole = 'focus' | 'in' | 'near' | 'out';

/** Set on the `<svg>` while a part is looked at; its value is the part. */
export const FOCUS_ATTRIBUTE = 'data-fg-focus';
export const ROLE_ATTRIBUTE = 'data-fg-part';

export function focusPart(
  svg: SVGSVGElement,
  index: DiagramIndex,
  model: FlowModel,
  parts: DiagramParts,
  part: string | null,
): void {
  for (const marked of svg.querySelectorAll(`[${ROLE_ATTRIBUTE}]`)) {
    marked.removeAttribute(ROLE_ATTRIBUTE);
  }
  if (!part || !parts.get(part)) {
    svg.removeAttribute(FOCUS_ATTRIBUTE);
    return;
  }
  svg.setAttribute(FOCUS_ATTRIBUTE, part);

  const inside = (id: string) => parts.contains(part, id);
  const near = new Set<string>();
  const edges = new Map(model.edges.map((edge) => [edge.key, edge]));
  for (const edge of model.edges) {
    if (inside(edge.from) && !inside(edge.to)) near.add(edge.to);
    if (inside(edge.to) && !inside(edge.from)) near.add(edge.from);
  }

  for (const element of index.elements) {
    const { type, id } = element.ref;
    let role: PartRole = 'out';
    if (type === 'group') {
      role =
        id === part
          ? 'focus'
          : inside(id)
            ? 'in'
            : near.has(id)
              ? 'near'
              : 'out';
    } else if (type === 'node') {
      role = inside(id) ? 'in' : near.has(id) ? 'near' : 'out';
    } else if (type === 'edge') {
      const edge = edges.get(id);
      if (edge) {
        const from = inside(edge.from);
        const to = inside(edge.to);
        role = from && to ? 'in' : from || to ? 'near' : 'out';
      }
    }
    for (const drawn of element.parts) drawn.setAttribute(ROLE_ATTRIBUTE, role);
  }
}
