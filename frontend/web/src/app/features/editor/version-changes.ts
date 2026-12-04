import { computed, effect, signal, untracked } from '@angular/core';
import {
  type FlowDiff,
  diffCounts,
  flowDiff,
  parseFlowchart,
} from '@freagram/diagram-edit';
import { indexDiagram, markChanges } from '@freagram/diagram-render';
import type { RenderedDiagram } from '../../core/mermaid/mermaid-renderer';

export interface VersionChangesSource {
  /** The past version looked at, if any. */
  previewCode: () => string | null;
  /** The diagram as it is now. */
  currentCode: () => string;
  /** What is drawn, and the code it was drawn from. */
  rendered: () => RenderedDiagram | null;
  renderedCode: () => string | null;
}

/**
 * What has changed in a flowchart since the past version being looked at:
 * counted for the banner, and marked on that version's drawing (what is
 * gone since in red, what says something else now in amber). Made by a
 * page, in its injection context.
 */
export class VersionChanges {
  /** Marked on the drawing (the counts are shown either way). */
  readonly shown = signal(true);

  readonly diff = computed<FlowDiff | null>(() => {
    const previewCode = this.source.previewCode();
    if (previewCode === null) return null;
    const before = parseFlowchart(previewCode);
    const after = before ? parseFlowchart(this.source.currentCode()) : null;
    return before && after ? flowDiff(before, after) : null;
  });

  readonly counts = computed(() => {
    const diff = this.diff();
    return diff ? diffCounts(diff) : null;
  });

  constructor(private readonly source: VersionChangesSource) {
    effect(() => {
      const rendered = this.source.rendered();
      const diff = this.diff();
      const shown = this.shown();
      // Only on the drawing of the version itself.
      const ofPreview =
        rendered !== null &&
        this.source.renderedCode() === this.source.previewCode();
      if (!rendered) return;
      untracked(() => {
        const index = indexDiagram('flowchart', rendered.svg);
        if (!index) return;
        markChanges(
          rendered.svg,
          index,
          ofPreview && diff && shown ? diff : null,
        );
      });
    });
  }
}
