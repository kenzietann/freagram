import {
  type DiagramError,
  type DiagramStyle,
  buildMermaidConfig,
  detectDiagramKind,
} from '@freagram/shared';
import type { Mermaid, MermaidConfig } from 'mermaid';
import { readLayout } from '@freagram/diagram-edit';
import { arrangeFlowchart, clearLabels } from './arrange';
import { toDiagramError } from './diagram-error';
import { sanitizeSvg } from './sanitize-svg';

export interface RenderedDiagram {
  ok: true;
  /** Sanitised, detached element: safe to insert into a page. */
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

export interface RenderOptions {
  /** False draws labels as plain SVG text (used for portable exports). */
  htmlLabels?: boolean;
}

let counter = 0;

/**
 * Turns Mermaid source into a sanitised SVG element — or into an error
 * positioned in the source as it was written.
 *
 * This is the one way Freagram draws a diagram: the editor, the public view
 * and the headless renderer behind the API all go through here, so they
 * cannot disagree about what a diagram looks like or where its error is.
 *
 * Mermaid's configuration is global: callers must not run two renders at the
 * same time in one document.
 */
export async function renderDiagram(
  mermaid: Mermaid,
  code: string,
  style: DiagramStyle,
  options: RenderOptions = {},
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

  // Mermaid measures text in the live document, so it needs a real (but
  // invisible) place to work in.
  const scratch = document.createElement('div');
  scratch.setAttribute('aria-hidden', 'true');
  scratch.style.cssText =
    'position:absolute;left:-100000px;top:0;visibility:hidden;pointer-events:none;';
  document.body.appendChild(scratch);

  try {
    mermaid.initialize(
      buildMermaidConfig({
        ...style,
        ...options,
        kind: detectDiagramKind(code),
      }) as MermaidConfig,
    );
    const id = `fg-diagram-${++counter}`;
    const result = await mermaid.render(id, code, scratch);
    const svg = sanitizeSvg(result.svg);
    if (!svg) throw new Error('Mermaid produced no drawing.');
    // What was moved by hand goes where it was put; lines stop short of
    // their labels. (Measured in the page, so for a moment it is in it.)
    scratch.appendChild(svg);
    if (result.diagramType.startsWith('flowchart')) {
      arrangeFlowchart(svg, code, readLayout(code));
    } else {
      clearLabels(svg);
    }
    svg.remove();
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

/** Text is measured during layout, so the diagram font must be there first. */
export async function waitForDiagramFonts(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loaded = Promise.all([
    document.fonts.load('400 16px "Plus Jakarta Sans Variable"'),
    document.fonts.load('600 16px "Plus Jakarta Sans Variable"'),
  ]).catch(() => undefined);
  // Never hold up the first render for long if a font fails to load.
  await Promise.race([
    loaded,
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

/**
 * Gives the SVG explicit pixel dimensions. Mermaid emits `width="100%"` plus
 * a max-width; whoever shows the drawing does its own scaling and needs the
 * natural size.
 */
export function naturalSize(svg: SVGSVGElement): {
  width: number;
  height: number;
} {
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
