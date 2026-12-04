import { Injectable, inject } from '@angular/core';
import { type DiagramStyle, themeMeta } from '@freagram/shared';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../mermaid/mermaid-renderer';
import {
  type StandaloneSvg,
  TaintedCanvasError,
  embeddedFontCss,
  exportFileName,
  rasterize,
  standaloneSvg,
} from '@freagram/diagram-render';
import { importFresh } from '../update/fresh-import';

export type ExportFormat = 'svg' | 'png' | 'pdf';
export type ExportBackground = 'transparent' | 'solid';
export const PNG_SCALES = [1, 2, 4] as const;
export type PngScale = (typeof PNG_SCALES)[number];

export interface ExportRequest {
  title: string;
  code: string;
  style: DiagramStyle;
  /** What is on the canvas right now. */
  rendered: RenderedDiagram;
  format: ExportFormat;
  background: ExportBackground;
  /** PNG only. */
  scale: PngScale;
  /**
   * SVG only: draw labels as plain SVG text instead of embedded HTML, so the
   * file also opens correctly in design and office tools.
   */
  portableText: boolean;
}

export interface ExportResult {
  fileName: string;
  blob: Blob;
  /** Pixel size (PNG) or drawing size (SVG, PDF). */
  width: number;
  height: number;
  /** Something the user should know, e.g. a reduced scale. */
  note: string | null;
}

/** Pixels per PDF point: CSS defines 96 px and PDF 72 pt to the inch. */
const POINTS_PER_PIXEL = 0.75;
/** Resolution of the picture placed inside a PDF. */
const PDF_RASTER_SCALE = 3;

/**
 * Produces the downloadable files. Everything happens in the browser: the
 * diagram never leaves the page to be exported.
 */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly renderer = inject(MermaidRenderer);

  async export(request: ExportRequest): Promise<ExportResult> {
    const background =
      request.background === 'solid'
        ? themeMeta(request.style.theme).background
        : null;

    if (request.format === 'svg') {
      const drawing = request.portableText
        ? await this.portable(request)
        : request.rendered;
      const svg = await this.standalone(drawing, background);
      return {
        fileName: exportFileName(request.title, 'svg'),
        blob: new Blob(
          [`<?xml version="1.0" encoding="UTF-8"?>\n${svg.markup}\n`],
          { type: 'image/svg+xml;charset=utf-8' },
        ),
        width: svg.width,
        height: svg.height,
        note: null,
      };
    }

    if (request.format === 'png') {
      const raster = await this.raster(request, background, request.scale);
      return {
        fileName: exportFileName(request.title, 'png'),
        blob: raster.blob,
        width: raster.width,
        height: raster.height,
        note:
          raster.scale < request.scale
            ? `This diagram is too large for ${request.scale}× in a browser; it was exported at ${raster.scale}×.`
            : null,
      };
    }

    // PDF: one page exactly the size of the diagram. A PDF page is opaque,
    // so the background is always the theme's own surface colour.
    const surface = themeMeta(request.style.theme).background;
    const raster = await this.raster(request, surface, PDF_RASTER_SCALE);
    const svg = await this.standalone(request.rendered, surface);
    const { jsPDF } = await importFresh(() => import('jspdf'));
    const width = svg.width * POINTS_PER_PIXEL;
    const height = svg.height * POINTS_PER_PIXEL;
    const pdf = new jsPDF({
      unit: 'pt',
      format: [width, height],
      orientation: width > height ? 'landscape' : 'portrait',
      compress: true,
    });
    pdf.setProperties({ title: request.title, creator: 'Freagram' });
    const png = new Uint8Array(await raster.blob.arrayBuffer());
    pdf.addImage(png, 'PNG', 0, 0, width, height, undefined, 'FAST');
    return {
      fileName: exportFileName(request.title, 'pdf'),
      blob: pdf.output('blob'),
      width: svg.width,
      height: svg.height,
      note: null,
    };
  }

  /** Starts the browser's download of a finished export. */
  download(result: ExportResult): void {
    const url = URL.createObjectURL(result.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Give the browser a moment to start reading the blob.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  private async standalone(
    drawing: RenderedDiagram,
    background: string | null,
  ): Promise<StandaloneSvg> {
    return standaloneSvg(drawing, {
      background,
      fontCss: await embeddedFontCss(drawing.svg.textContent ?? ''),
    });
  }

  /**
   * Rasterises what is on the canvas. Some browsers refuse to read back a
   * bitmap that contains HTML labels; in that case the diagram is rendered
   * again with plain SVG text and that picture is used instead.
   */
  private async raster(
    request: ExportRequest,
    background: string | null,
    scale: number,
  ) {
    try {
      return await rasterize(
        await this.standalone(request.rendered, background),
        scale,
      );
    } catch (error) {
      if (!(error instanceof TaintedCanvasError)) throw error;
      return rasterize(
        await this.standalone(await this.portable(request), background),
        scale,
      );
    }
  }

  private async portable(request: ExportRequest): Promise<RenderedDiagram> {
    const outcome = await this.renderer.render(request.code, request.style, {
      htmlLabels: false,
    });
    if (!outcome.ok) {
      throw new Error(
        `The diagram could not be rendered for export: ${outcome.error.message}`,
      );
    }
    return outcome;
  }
}
