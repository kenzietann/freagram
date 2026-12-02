import {
  DIAGRAM_LAYOUTS,
  DIAGRAM_THEMES,
  type DiagramLayout,
  type DiagramTheme,
  MAX_RENDER_SCALE,
  MIN_RENDER_SCALE,
  RENDER_BACKGROUNDS,
  RENDER_FORMATS,
  type RenderBackground,
  type RenderFormat,
  type RenderOptionsDto,
  type RenderRequestDto,
  type ValidateRequestDto,
} from '@freagram/shared';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDiagramCode } from '../common/validators';

/** How to draw: every option has a sensible default. */
export class RenderOptionsParams implements RenderOptionsDto {
  /** `svg` (default) or `png`. */
  @IsOptional()
  @IsIn(RENDER_FORMATS)
  format?: RenderFormat;

  /** Defaults to the diagram's own theme (`default` for raw code). */
  @IsOptional()
  @IsIn(DIAGRAM_THEMES)
  theme?: DiagramTheme;

  /** Defaults to the diagram's own layout engine (`elk` for raw code). */
  @IsOptional()
  @IsIn(DIAGRAM_LAYOUTS)
  layout?: DiagramLayout;

  /** PNG pixel density, 1–4. Default 2. Ignored for SVG. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(MIN_RENDER_SCALE)
  @Max(MAX_RENDER_SCALE)
  scale?: number;

  /** `solid` (the theme's surface colour, default) or `transparent`. */
  @IsOptional()
  @IsIn(RENDER_BACKGROUNDS)
  background?: RenderBackground;
}

/** The options for a stored diagram's picture. */
export class RenderDiagramParams extends RenderOptionsParams {
  /**
   * Ignored by the server. A client can put the time the diagram last changed
   * here, so that its own image cache never shows an older picture.
   */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  v?: string;
}

export class RenderBody
  extends RenderOptionsParams
  implements RenderRequestDto
{
  @IsDiagramCode()
  code!: string;
}

export class ValidateBody implements ValidateRequestDto {
  @IsDiagramCode()
  code!: string;
}
