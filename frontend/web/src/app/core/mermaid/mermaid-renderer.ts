import { Injectable } from '@angular/core';
import {
  type MermaidRenderOptions,
  buildMermaidConfig,
} from '@freagram/shared';
import type { Mermaid, MermaidConfig } from 'mermaid';
import { type DiagramError, toDiagramError } from './diagram-error';
import { sanitizeSvg } from './sanitize-svg';

export interface RenderedDiagram {
  ok: true;
  /** Sanitised, detached element: safe to insert into the page. */
  svg: SVGSVGElement;
  /** Natural size of the drawing, in CSS pixels. */
  width: number;
  height: number;
  /** Mermaid's own name for the diagram type. */
  diagramType: string;
}

export interface FailedRender {
  ok: false;
  error: DiagramError;
}

export type RenderOutcome = RenderedDiagram | FailedRender;

/**
 * The one place Mermaid is driven from.
 *
 * - Mermaid (≈ 1 MB) is loaded on first use, not with the app.
 * - Renders run strictly one after another: Mermaid's configuration is
 *   global, so interleaved renders could pick up each other's theme.
 * - Every SVG is sanitised with DOMPurify before it is handed out, on top of
 *   Mermaid's own `securityLevel: 'strict'`.
 */
@Injectable({ providedIn: 'root' })
export class MermaidRenderer {
  private mermaid: Promise<Mermaid> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private counter = 0;

  render(code: string, options: MermaidRenderOptions): Promise<RenderOutcome> {
    const run = this.queue.then(() => this.renderNow(code, options));
    // A failure must not jam the queue.
    this.queue = run.catch(() => undefined);
    return run;
  }

  private load(): Promise<Mermaid> {
    this.mermaid ??= Promise.all([
      import('mermaid').then((module) => module.default),
      waitForFonts(),
    ]).then(([mermaid]) => mermaid);
    return this.mermaid;
  }

  private async renderNow(
    code: string,
    options: MermaidRenderOptions,
  ): Promise<RenderOutcome> {
    if (!code.trim()) {
      return {
        ok: false,
        error: {
          message:
            'The diagram is empty. Start with a diagram keyword such as flowchart TD.',
          detail: null,
          line: null,
          column: null,
        },
      };
    }

    const mermaid = await this.load();
    // Mermaid measures text in the live document, so it needs a real (but
    // invisible) place to work in.
    const scratch = document.createElement('div');
    scratch.setAttribute('aria-hidden', 'true');
    scratch.style.cssText =
      'position:absolute;left:-100000px;top:0;visibility:hidden;pointer-events:none;';
    document.body.appendChild(scratch);

    try {
      mermaid.initialize(buildMermaidConfig(options) as MermaidConfig);
      const id = `fg-diagram-${++this.counter}`;
      const result = await mermaid.render(id, code, scratch);
      const svg = sanitizeSvg(result.svg);
      if (!svg) throw new Error('Mermaid produced no drawing.');
      const { width, height } = naturalSize(svg);
      return { ok: true, svg, width, height, diagramType: result.diagramType };
    } catch (error) {
      return { ok: false, error: toDiagramError(error, code) };
    } finally {
      scratch.remove();
      // Mermaid can leave helper nodes behind when a render throws.
      document
        .querySelectorAll(
          'body > [id^="dfg-diagram-"], body > [id^="fg-diagram-"]',
        )
        .forEach((node) => node.remove());
    }
  }
}

/** Text is measured during layout, so the diagram font must be there first. */
async function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loaded = Promise.all([
    document.fonts.load('400 16px "Plus Jakarta Sans Variable"'),
    document.fonts.load('600 16px "Plus Jakarta Sans Variable"'),
  ]).catch(() => undefined);
  // Never hold up the first render for long if a font fails to load.
  await Promise.race([
    loaded,
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
}

/**
 * Gives the SVG explicit pixel dimensions. Mermaid emits `width="100%"` plus
 * a max-width; the canvas does its own scaling and needs the natural size.
 */
function naturalSize(svg: SVGSVGElement): { width: number; height: number } {
  const viewBox = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  let width = 0;
  let height = 0;
  if (viewBox && viewBox.length === 4 && viewBox.every(Number.isFinite)) {
    [, , width, height] = viewBox;
  }
  if (!(width > 0 && height > 0)) {
    width = parseFloat(svg.getAttribute('width') ?? '') || 800;
    height = parseFloat(svg.getAttribute('height') ?? '') || 600;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.style.maxWidth = 'none';
  svg.style.display = 'block';
  return { width, height };
}
