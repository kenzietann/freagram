import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { ValidationResultDto } from '@freagram/shared';
import type { Response } from 'express';
import { CurrentPrincipal, RequireScope } from '../auth/decorators';
import type { Principal } from '../auth/principal';
import { UuidPipe } from '../common/http';
import { ValidationResultModel } from '../openapi/api.models';
import { ApiDiagramId, ApiErrors } from '../openapi/decorators';
import { RenderBody, RenderDiagramParams, ValidateBody } from './dto';
import type { RenderedImage } from './render-cache';
import { RenderService } from './render.service';

/** A file name that is safe inside a Content-Disposition header. */
function fileName(title: string, mimeType: string): string {
  const extension = mimeType === 'image/png' ? 'png' : 'svg';
  const base = title
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .toLowerCase();
  return `${base || 'diagram'}.${extension}`;
}

function send(response: Response, image: RenderedImage, name: string): void {
  response.status(200);
  response.setHeader('Content-Type', image.mimeType);
  response.setHeader('Content-Length', String(image.bytes.length));
  response.setHeader('Content-Disposition', `inline; filename="${name}"`);
  response.setHeader('X-Diagram-Width', String(image.width));
  response.setHeader('X-Diagram-Height', String(image.height));
  response.setHeader('X-Diagram-Scale', String(image.scale));
  // The SVG is sanitised, and this makes sure of it: opened directly in a
  // browser it is a picture, never a document that can run or load anything.
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; sandbox",
  );
  response.end(image.bytes);
}

/** `"abc"`, `W/"abc"` or a list of them: does it name this ETag? */
function matches(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header
    .split(',')
    .map((part) => part.trim().replace(/^W\//, ''))
    .some((candidate) => candidate === etag || candidate === '*');
}

/** The image itself, as the body of the response. */
const ApiImage = () =>
  ApiResponse({
    status: 200,
    description:
      'The image. `X-Diagram-Width`, `X-Diagram-Height` and `X-Diagram-Scale` give its pixel size.',
    content: {
      'image/svg+xml': { schema: { type: 'string' } },
      'image/png': { schema: { type: 'string', format: 'binary' } },
    },
  });

@ApiTags('Validate and render')
@Controller('v1')
export class RenderController {
  constructor(private readonly renders: RenderService) {}

  /**
   * Checks Mermaid source without storing or drawing it. Always answers 200:
   * `valid: false` comes with the message and the line of the first error.
   */
  @Post('validate')
  @HttpCode(200)
  @RequireScope('diagrams:read')
  @ApiOperation({ summary: 'Validate Mermaid code' })
  @ApiErrors(400, 403, 503, 504)
  @ApiResponse({ status: 200, type: ValidationResultModel })
  validate(@Body() body: ValidateBody): Promise<ValidationResultDto> {
    return this.renders.validate(body.code);
  }

  /**
   * Draws Mermaid source and answers with the image itself (SVG or PNG).
   * A diagram with an error answers 422 `invalid_diagram` and says where.
   */
  @Post('render')
  @HttpCode(200)
  @RequireScope('diagrams:read')
  @ApiImage()
  @ApiOperation({ summary: 'Render Mermaid code as SVG or PNG' })
  @ApiErrors(400, 403, 422, 503, 504)
  async render(
    @CurrentPrincipal() principal: Principal,
    @Body() body: RenderBody,
    @Res() response: Response,
  ): Promise<void> {
    const { code, ...options } = body;
    const image = await this.renders.renderCode(principal, code, options);
    send(response, image, fileName('diagram', image.mimeType));
  }

  /**
   * A stored diagram as an image, in its own theme and layout unless the
   * query says otherwise. Supports `If-None-Match`.
   */
  @Get('diagrams/:id/render')
  @ApiDiagramId()
  @ApiImage()
  @ApiHeader({
    name: 'If-None-Match',
    required: false,
    description:
      'The `ETag` of a picture you already have: answers 304 if it is still current.',
  })
  @ApiResponse({ status: 304, description: 'You already have this picture.' })
  @ApiOperation({ summary: 'Render a stored diagram as SVG or PNG' })
  @ApiErrors(400, 403, 404, 422, 503, 504)
  async renderDiagram(
    @CurrentPrincipal() principal: Principal,
    @Param('id', UuidPipe) id: string,
    @Query() params: RenderDiagramParams,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { v, ...options } = params;
    const { image, etag, title } = await this.renders.renderDiagram(
      principal,
      id,
      options,
    );
    response.setHeader('ETag', etag);
    if (matches(ifNoneMatch, etag)) {
      response.status(304).end();
      return;
    }
    send(response, image, fileName(title, image.mimeType));
  }
}
