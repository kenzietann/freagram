import { type DiagramKind, detectDiagramKind } from '@freagram/shared';
import { erAdapter } from './er/adapter';
import { flowchartAdapter } from './flowchart/adapter';
import type { VisualAdapter, VisualDocument } from './model';
import { sequenceAdapter } from './sequence/adapter';

/**
 * The kinds of diagram that can be edited visually. To add one, write its
 * adapter (see `TODO.md`) and list it here; the web app additionally needs
 * to know where the adapter's elements are in the drawn diagram (a
 * "locator").
 */
const ADAPTERS: readonly VisualAdapter[] = [
  flowchartAdapter,
  sequenceAdapter,
  erAdapter,
];

export function visualAdapterFor(kind: DiagramKind): VisualAdapter | null {
  return ADAPTERS.find((adapter) => adapter.kind === kind) ?? null;
}

/** The kinds of diagram that have an adapter. */
export const VISUALLY_EDITABLE_KINDS: readonly DiagramKind[] = ADAPTERS.map(
  (adapter) => adapter.kind,
);

/**
 * Reads source for visual editing, whatever kind of diagram it is. Null if
 * that kind has no adapter, or the source is beyond what its adapter
 * understands.
 */
export function openVisualDocument(code: string): VisualDocument | null {
  try {
    return visualAdapterFor(detectDiagramKind(code))?.open(code) ?? null;
  } catch {
    return null;
  }
}
