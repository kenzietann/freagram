import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@freagram/shared';

@Controller('health')
export class HealthController {
  @Get()
  health(): HealthResponse {
    return {
      status: 'ok',
      service: 'renderer',
      uptimeSeconds: Math.round(process.uptime()),
      checks: {},
    };
  }
}
