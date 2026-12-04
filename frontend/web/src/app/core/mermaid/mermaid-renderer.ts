import { Injectable } from '@angular/core';
import {
  type RenderOptions,
  type RenderOutcome,
  renderDiagram,
  waitForDiagramFonts,
} from '@freagram/diagram-render';
import type { DiagramStyle } from '@freagram/shared';
import type { Mermaid } from 'mermaid';

export type {
  FailedRender,
  RenderOptions,
  RenderOutcome,
  RenderedDiagram,
} from '@freagram/diagram-render';
import { importFresh } from '../update/fresh-import';

/**
 * The one place the web app drives Mermaid from. The drawing itself is done
 * by `renderDiagram` (shared with the headless renderer behind the API); this
 * service adds what a long-lived page needs:
 *
 * - Mermaid (≈ 1 MB) is loaded on first use, not with the app.
 * - Renders run strictly one after another: Mermaid's configuration is
 *   global, so interleaved renders could pick up each other's theme.
 */
@Injectable({ providedIn: 'root' })
export class MermaidRenderer {
  private mermaid: Promise<Mermaid> | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  render(
    code: string,
    style: DiagramStyle,
    options: RenderOptions = {},
  ): Promise<RenderOutcome> {
    const run = this.queue.then(async () =>
      renderDiagram(await this.load(), code, style, options),
    );
    // A failure must not jam the queue.
    this.queue = run.catch(() => undefined);
    return run;
  }

  private load(): Promise<Mermaid> {
    this.mermaid ??= Promise.all([
      importFresh(() => import('mermaid').then((module) => module.default)),
      waitForDiagramFonts(),
    ])
      .then(([mermaid]) => mermaid)
      .catch((error: unknown) => {
        // (Not kept: the next drawing tries again.)
        this.mermaid = null;
        throw error;
      });
    return this.mermaid;
  }
}
