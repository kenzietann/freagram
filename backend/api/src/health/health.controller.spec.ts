import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { HealthController } from './health.controller';

function controllerWith(query: () => Promise<unknown>) {
  return new HealthController({ query } as unknown as DataSource);
}

describe('HealthController', () => {
  it('reports liveness without touching the database', () => {
    const query = jest.fn();
    expect(controllerWith(query).live()).toEqual({ status: 'ok' });
    expect(query).not.toHaveBeenCalled();
  });

  it('reports ok when the database answers', async () => {
    const result = await controllerWith(async () => [
      { '?column?': 1 },
    ]).ready();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('api');
    expect(result.checks.database).toBe('up');
    expect(typeof result.uptimeSeconds).toBe('number');
  });

  it('throws 503 with a structured body when the database is down', async () => {
    const controller = controllerWith(async () => {
      throw new Error('connection refused');
    });
    await expect(controller.ready()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await controller.ready().catch((error: ServiceUnavailableException) => {
      expect(error.getResponse()).toMatchObject({
        status: 'error',
        checks: { database: 'down' },
      });
    });
  });
});
