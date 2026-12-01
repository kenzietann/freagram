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
  type RendererJob,
  isWithinDiagramLimit,
} from '@freagram/shared';
import {
  IsIn,
  IsNumber,
  IsString,
  Max,
  Min,
  type ValidationOptions,
  registerDecorator,
} from 'class-validator';

/** Mermaid source of at most 1 MB — the same bound the API enforces. */
function IsDiagramCode(options?: ValidationOptions) {
  return (target: object, propertyName: string) => {
    registerDecorator({
      name: 'isDiagramCode',
      target: target.constructor,
      propertyName,
      options: {
        message: 'code must be Mermaid source text of at most 1 MB',
        ...options,
      },
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && isWithinDiagramLimit(value),
      },
    });
  };
}

export class RenderJobBody implements RendererJob {
  @IsString()
  @IsDiagramCode()
  code!: string;

  @IsIn(RENDER_FORMATS)
  format!: RenderFormat;

  @IsIn(DIAGRAM_THEMES)
  theme!: DiagramTheme;

  @IsIn(DIAGRAM_LAYOUTS)
  layout!: DiagramLayout;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(MIN_RENDER_SCALE)
  @Max(MAX_RENDER_SCALE)
  scale!: number;

  @IsIn(RENDER_BACKGROUNDS)
  background!: RenderBackground;
}

export class ValidateBody {
  @IsString()
  @IsDiagramCode()
  code!: string;
}
