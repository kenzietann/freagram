import {
  Body,
  Controller,
  GatewayTimeoutException,
  HttpCode,
  InternalServerErrorException,
  Logger,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import type { RendererResult, ValidationResultDto } from '@freagram/shared';
import { RenderJobBody, ValidateBody } from './dto';
import {
  RenderTimeoutError,
  RendererBusyError,
  RendererUnavailableError,
} from './errors';
import { RenderService } from './render.service';
import { RendererTokenGuard } from './token.guard';

/**
 * The renderer's whole interface, for the API alone.
 *
 * A diagram that cannot be drawn is an ordinary answer (`ok: false` with the
 * position of the error), not an HTTP error: HTTP errors here mean the
 * renderer itself could not do its job.
 */
@UseGuards(RendererTokenGuard)
@Controller()
export class RenderController {
  private readonly logger = new Logger('Render');

  constructor(private readonly renders: RenderService) {}

  @Post('render')
  @HttpCode(200)
  render(@Body() body: RenderJobBody): Promise<RendererResult> {
    return this.guarded(() => this.renders.render(body));
  }

  @Post('validate')
  @HttpCode(200)
  validate(@Body() body: ValidateBody): Promise<ValidationResultDto> {
    return this.guarded(() => this.renders.validate(body.code));
  }

  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof RendererBusyError) {
        throw new ServiceUnavailableException({
          code: 'renderer_busy',
          message: 'The renderer is at capacity. Try again in a moment.',
        });
      }
      if (error instanceof RenderTimeoutError) {
        throw new GatewayTimeoutException({
          code: 'render_timeout',
          message: error.message,
        });
      }
      if (error instanceof RendererUnavailableError) {
        throw new ServiceUnavailableException({
          code: 'renderer_unavailable',
          message: error.message,
        });
      }
      // The message of an unexpected failure may quote the diagram: log what
      // kind of error it was, never its text.
      this.logger.error(
        `Render failed unexpectedly (${error instanceof Error ? error.name : typeof error})`,
      );
      throw new InternalServerErrorException({
        code: 'render_failed',
        message: 'The diagram could not be rendered.',
      });
    }
  }
}
