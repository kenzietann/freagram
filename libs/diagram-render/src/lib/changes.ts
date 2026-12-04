import type { DiagramIndex } from './locate';

/**
 * What has changed since a past version, marked on that version's drawing:
 * written as `data-fg-change` on what draws each thing; the page's
 * stylesheet does the colouring (see `_changes.scss`), and an export never
 * carries any of it.
 *
 * - removed: gone since
 * - changed: still there, saying something else (or drawn as another shape)
 */
export type ChangeMark = 'removed' | 'changed';

/** Set on the `<svg>` while changes are marked. */
export const CHANGES_ATTRIBUTE = 'data-fg-changes';
export const CHANGE_ATTRIBUTE = 'data-fg-change';

export interface ChangesToMark {
  removed: { nodes: string[]; edges: string[]; groups: string[] };
  changed: { nodes: string[]; groups: string[] };
}

/** Marks the changes on the drawing, or clears the marks (`null`). */
export function markChanges(
  svg: SVGSVGElement,
  index: DiagramIndex,
  changes: ChangesToMark | null,
): void {
  for (const marked of svg.querySelectorAll(`[${CHANGE_ATTRIBUTE}]`)) {
    marked.removeAttribute(CHANGE_ATTRIBUTE);
  }
  if (!changes) {
    svg.removeAttribute(CHANGES_ATTRIBUTE);
    return;
  }
  svg.setAttribute(CHANGES_ATTRIBUTE, '');
  const marks = new Map<string, ChangeMark>();
  const put = (type: string, ids: string[], mark: ChangeMark) => {
    for (const id of ids) marks.set(`${type}:${id}`, mark);
  };
  put('node', changes.removed.nodes, 'removed');
  put('edge', changes.removed.edges, 'removed');
  put('group', changes.removed.groups, 'removed');
  put('node', changes.changed.nodes, 'changed');
  put('group', changes.changed.groups, 'changed');

  for (const element of index.elements) {
    const mark = marks.get(`${element.ref.type}:${element.ref.id}`);
    if (!mark) continue;
    for (const drawn of element.parts)
      drawn.setAttribute(CHANGE_ATTRIBUTE, mark);
  }
}
