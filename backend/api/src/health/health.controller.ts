import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import type { HealthResponse, LivenessResponse } from '@freagram/shared';
import { DataSource } from 'typeorm';
import { Public } from '../auth/decorators';
import { HealthModel } from '../openapi/api.models';
import { ApiPublicAccess } from '../openapi/decorators';

const DATABASE_CHECK_TIMEOUT_MS = 2000;

@ApiTags('Service')
@Public()
@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Liveness: the process is up. Does not touch dependencies. */
  @Get('live')
  @ApiOperation({ summary: 'Liveness' })
  @ApiPublicAccess()
  live(): LivenessResponse {
    return { status: 'ok' };
  }

  /** Readiness: the process is up and can reach its database. */
  @Get()
  @ApiOperation({ summary: 'Readiness (with the database)' })
  @ApiPublicAccess(503)
  @ApiResponse({ status: 200, type: HealthModel })
  async ready(): Promise<HealthResponse> {
    const databaseUp = await this.isDatabaseUp();
    const body: HealthResponse = {
      status: databaseUp ? 'ok' : 'error',
      service: 'api',
      uptimeSeconds: Math.round(process.uptime()),
      checks: { database: databaseUp ? 'up' : 'down' },
    };
    if (!databaseUp) {
      throw new ServiceUnavailableException(body);
    }
    return body;
  }

  private async isDatabaseUp(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), DATABASE_CHECK_TIMEOUT_MS);
    });
    try {
      const query = this.dataSource.query('SELECT 1').then(
        () => true as const,
        () => false as const,
      );
      return await Promise.race([query, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
