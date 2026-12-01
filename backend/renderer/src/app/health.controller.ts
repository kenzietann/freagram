import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { HealthResponse } from '@freagram/shared';
import {
  RENDER_PAGE_FACTORY,
  type RenderPageFactory,
} from '../render/render-page';

/**
 * Health of the service: 200 while it can draw, 503 once its browser has
 * failed to start. (The browser is started when the service boots; until
 * that has happened the service is simply still starting, and healthy.)
 */
@Controller('health')
export class HealthController {
  constructor(
    @Inject(RENDER_PAGE_FACTORY) private readonly factory: RenderPageFactory,
  ) {}

  @Get()
  health(): HealthResponse {
    const down = this.factory.state === 'down';
    const body: HealthResponse = {
      status: down ? 'error' : 'ok',
      service: 'renderer',
      uptimeSeconds: Math.round(process.uptime()),
      checks: { browser: down ? 'down' : 'up' },
    };
    if (down) throw new ServiceUnavailableException(body);
    return body;
  }
}
