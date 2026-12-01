import type { DiagramLayout, DiagramTheme } from './diagram';
import type { DiagramError } from './diagram-error';
import type { DiagramKind } from './diagram-type';

/** Image formats the renderer produces. */
export const RENDER_FORMATS = ['svg', 'png'] as const;
export type RenderFormat = (typeof RENDER_FORMATS)[number];

/**
 * - `solid`: the theme's own surface colour, as in the editor (default);
 * - `transparent`: no background at all.
 */
export const RENDER_BACKGROUNDS = ['solid', 'transparent'] as const;
export type RenderBackground = (typeof RENDER_BACKGROUNDS)[number];

export const RENDER_MIME_TYPES: Record<RenderFormat, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
};

/** PNG pixel density: 1 is the diagram's natural size. */
export const MIN_RENDER_SCALE = 1;
export const MAX_RENDER_SCALE = 4;
export const DEFAULT_RENDER_SCALE = 2;
export const DEFAULT_RENDER_FORMAT: RenderFormat = 'svg';
export const DEFAULT_RENDER_BACKGROUND: RenderBackground = 'solid';

/** How a diagram should be drawn. Everything is optional. */
export interface RenderOptionsDto {
  format?: RenderFormat;
  theme?: DiagramTheme;
  layout?: DiagramLayout;
  /** PNG only. */
  scale?: number;
  background?: RenderBackground;
}

/** Body of `POST /api/v1/render`. */
export interface RenderRequestDto extends RenderOptionsDto {
  code: string;
}

/** Body of `POST /api/v1/validate`. */
export interface ValidateRequestDto {
  code: string;
}

/** Whether Mermaid can parse the source — and if not, where it stops. */
export type ValidationResultDto =
  | { valid: true; kind: DiagramKind; diagramType: string }
  | { valid: false; kind: DiagramKind; error: DiagramError };

/** Error body of a 422 from the render endpoints. */
export interface InvalidDiagramBody {
  statusCode: 422;
  code: 'invalid_diagram';
  message: string;
  /** Where Mermaid stopped, in the source as it was sent. */
  diagramError: DiagramError;
}

// --- Between the API and the renderer service (internal) ---------------------------

/** A fully specified job for the renderer. */
export interface RendererJob {
  code: string;
  format: RenderFormat;
  theme: DiagramTheme;
  layout: DiagramLayout;
  scale: number;
  background: RenderBackground;
}

export type RendererResult =
  | {
      ok: true;
      format: RenderFormat;
      /** The SVG document, or the PNG as base64. */
      data: string;
      /** Pixel size of the image (for SVG: its natural size). */
      width: number;
      height: number;
      /** PNG: the scale actually used (lower than asked for huge diagrams). */
      scale: number;
    }
  | { ok: false; error: DiagramError };

/**
 * What the script inside the renderer's browser pages puts on
 * `window.__freagram` — the whole contract between the renderer service
 * (Node) and its pages (Chromium).
 */
export interface RenderPageApi {
  /** Resolves once Mermaid and the diagram font are ready to be used. */
  ready(): Promise<true>;
  render(job: RendererJob): Promise<RendererResult>;
  validate(code: string): Promise<ValidationResultDto>;
}

/** Header carrying the shared secret between the API and the renderer. */
export const RENDERER_TOKEN_HEADER = 'x-renderer-token';
