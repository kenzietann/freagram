import { createHash } from 'node:crypto';
import {
  HttpException,
  HttpStatus,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  DEFAULT_DIAGRAM_LAYOUT,
  DEFAULT_DIAGRAM_THEME,
  DEFAULT_RENDER_BACKGROUND,
  DEFAULT_RENDER_FORMAT,
  DEFAULT_RENDER_SCALE,
  type InvalidDiagramBody,
  RENDER_MIME_TYPES,
  type RenderOptionsDto,
  type RendererJob,
  type ValidationResultDto,
} from '@freagram/shared';
import type { Principal } from '../auth/principal';
import type { Diagram } from '../database/entities/diagram.entity';
import { DiagramAccessService } from '../diagrams/diagram-access.service';
import { RenderCache, type RenderedImage } from './render-cache';
import { RendererClient } from './renderer.client';

export interface DiagramRender {
  image: RenderedImage;
  /** Identifies exactly this picture of exactly this version. */
  etag: string;
  title: string;
}

function invalidDiagram(
  diagramError: InvalidDiagramBody['diagramError'],
): UnprocessableEntityException {
  const body: Omit<InvalidDiagramBody, 'statusCode'> = {
    code: 'invalid_diagram',
    message: `The diagram cannot be rendered: ${diagramError.message}`,
    diagramError,
  };
  return new UnprocessableEntityException(body);
}

/**
 * Validating and rendering diagrams for API clients. The drawing happens in
 * the renderer service, with the same code the web app draws with.
 */
/**
 * Pictures one person may have being drawn at once. The renderer has only a
 * few pages (RENDERER_POOL_SIZE, 2 by default) and a heavy diagram can hold
 * one for most of its timeout: one at a time each means nobody can take them
 * all. Counted in this API process (one per deployment).
 */
export const RENDERS_IN_FLIGHT_PER_USER = 1;

function renderInProgress(): HttpException {
  return new HttpException(
    {
      code: 'render_in_progress',
      message:
        'Another of your pictures is still being drawn. Try again when it is done.',
      retryAfterSeconds: 2,
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

@Injectable()
export class RenderService {
  private readonly cache = new RenderCache();
  /** Pictures being drawn, by person. */
  private readonly drawing = new Map<string, number>();

  constructor(
    private readonly renderer: RendererClient,
    private readonly access: DiagramAccessService,
  ) {}

  validate(code: string): Promise<ValidationResultDto> {
    return this.renderer.validate(code);
  }

  /** Draws Mermaid source that is not (or not yet) a stored diagram. */
  async renderCode(
    principal: Principal,
    code: string,
    options: RenderOptionsDto,
  ): Promise<RenderedImage> {
    return this.draw(principal.userId, this.job(code, options));
  }

  /**
   * Draws a stored diagram, in its own theme and layout unless told
   * otherwise. Anyone who may open the diagram may have a picture of it.
   */
  async renderDiagram(
    principal: Principal,
    diagramId: string,
    options: RenderOptionsDto,
  ): Promise<DiagramRender> {
    const { diagram } = await this.access.require(
      principal,
      diagramId,
      'viewer',
    );
    return this.renderStored(principal.userId, diagram, options);
  }

  /**
   * Draws a stored diagram that the caller has already been allowed to see
   * (a share link's, say). `drawer` is whose pictures are counted while
   * being drawn: a person, or whatever stands for the anonymous caller.
   */
  async renderStored(
    drawer: string,
    diagram: Pick<
      Diagram,
      'id' | 'version' | 'code' | 'theme' | 'layout' | 'title'
    >,
    options: RenderOptionsDto,
  ): Promise<DiagramRender> {
    const job = this.job(diagram.code, {
      ...options,
      theme: options.theme ?? diagram.theme,
      layout: options.layout ?? diagram.layout,
    });
    // Everything the picture depends on. (The version changes with the code.)
    const key = createHash('sha256')
      .update(
        [
          diagram.id,
          diagram.version,
          job.format,
          job.theme,
          job.layout,
          job.scale,
          job.background,
        ].join('|'),
      )
      .digest('base64url')
      .slice(0, 32);

    let image = this.cache.get(key);
    if (!image) {
      image = await this.draw(drawer, job);
      this.cache.set(key, image);
    }
    return { image, etag: `"${key}"`, title: diagram.title };
  }

  private job(code: string, options: RenderOptionsDto): RendererJob {
    const format = options.format ?? DEFAULT_RENDER_FORMAT;
    return {
      code,
      format,
      theme: options.theme ?? DEFAULT_DIAGRAM_THEME,
      layout: options.layout ?? DEFAULT_DIAGRAM_LAYOUT,
      // An SVG has no pixel density: do not let the option vary its cache key.
      scale: format === 'png' ? (options.scale ?? DEFAULT_RENDER_SCALE) : 1,
      background: options.background ?? DEFAULT_RENDER_BACKGROUND,
    };
  }

  private async draw(who: string, job: RendererJob): Promise<RenderedImage> {
    const busy = this.drawing.get(who) ?? 0;
    if (busy >= RENDERS_IN_FLIGHT_PER_USER) throw renderInProgress();
    this.drawing.set(who, busy + 1);
    let result: Awaited<ReturnType<RendererClient['render']>>;
    try {
      result = await this.renderer.render(job);
    } finally {
      const left = (this.drawing.get(who) ?? 1) - 1;
      if (left > 0) this.drawing.set(who, left);
      else this.drawing.delete(who);
    }
    if (!result.ok) throw invalidDiagram(result.error);
    return {
      mimeType: RENDER_MIME_TYPES[result.format],
      bytes:
        result.format === 'png'
          ? Buffer.from(result.data, 'base64')
          : Buffer.from(result.data, 'utf8'),
      width: result.width,
      height: result.height,
      scale: result.scale,
    };
  }
}
