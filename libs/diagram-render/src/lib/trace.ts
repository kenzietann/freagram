import {
  type ElementRef,
  type VisualElement,
  refKey,
} from '@freagram/diagram-edit';
import type { DiagramIndex } from './locate';

/**
 * Following one thing through a busy diagram: while a node (or a line) is
 * selected, it, the lines that meet it and what those lead to stay as they
 * are, and everything else steps back.
 *
 * As with looking at a part (`focus.ts`), only attributes are written; the
 * page's stylesheet does the fading (`_parts.scss`), and an export never
 * carries any of it.
 */
export const TRACING_ATTRIBUTE = 'data-fg-tracing';
export const TRACE_ATTRIBUTE = 'data-fg-trace';

/** Fewer things than this are followed by eye without help. */
const WORTH_TRACING = 8;

export function traceSelection(
  svg: SVGSVGElement,
  index: DiagramIndex,
  elements: readonly VisualElement[],
  selected: ElementRef | null,
): void {
  for (const marked of svg.querySelectorAll(`[${TRACE_ATTRIBUTE}]`)) {
    marked.removeAttribute(TRACE_ATTRIBUTE);
  }
  svg.removeAttribute(TRACING_ATTRIBUTE);
  if (!selected || elements.length < WORTH_TRACING) return;

  const lines = elements.filter((element) => element.from && element.to);
  const lit = new Set<string>([refKey(selected)]);
  const chosen = lines.find((line) => refKey(line.ref) === refKey(selected));
  if (chosen?.from && chosen.to) {
    lit.add(refKey(chosen.from));
    lit.add(refKey(chosen.to));
  } else {
    for (const line of lines) {
      if (!line.from || !line.to) continue;
      const from = refKey(line.from);
      const to = refKey(line.to);
      if (from !== refKey(selected) && to !== refKey(selected)) continue;
      lit.add(refKey(line.ref));
      lit.add(from);
      lit.add(to);
    }
  }
  // Something nothing leads to or from: there is nothing to follow.
  if (lit.size < 2) return;

  svg.setAttribute(TRACING_ATTRIBUTE, '');
  for (const element of index.elements) {
    // A group is a frame around others, not one of them: it stays.
    if (element.ref.type === 'group') continue;
    const role = lit.has(refKey(element.ref)) ? 'on' : 'off';
    for (const drawn of element.parts) {
      // (An attribute's row lies inside its entity, which already has one.)
      if (!drawn.hasAttribute(TRACE_ATTRIBUTE)) {
        drawn.setAttribute(TRACE_ATTRIBUTE, role);
      }
    }
  }
}
