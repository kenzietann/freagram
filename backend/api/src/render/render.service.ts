import { createHash } from 'node:crypto';
import { Injectable, UnprocessableEntityException } from '@nestjs/common';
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
@Injectable()
export class RenderService {
  private readonly cache = new RenderCache();

  constructor(
    private readonly renderer: RendererClient,
    private readonly access: DiagramAccessService,
  ) {}

  validate(code: string): Promise<ValidationResultDto> {
    return this.renderer.validate(code);
  }

  /** Draws Mermaid source that is not (or not yet) a stored diagram. */
  async renderCode(
    code: string,
    options: RenderOptionsDto,
  ): Promise<RenderedImage> {
    return this.draw(this.job(code, options));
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
      image = await this.draw(job);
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

  private async draw(job: RendererJob): Promise<RenderedImage> {
    const result = await this.renderer.render(job);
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
