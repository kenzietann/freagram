import { ServiceUnavailableException } from '@nestjs/common';
import type { RenderPageFactory } from '../render/render-page';
import { HealthController } from './health.controller';

function controllerWith(state: RenderPageFactory['state']): HealthController {
  return new HealthController({
    state,
    create: () => Promise.reject(new Error('not used')),
    shutdown: () => Promise.resolve(),
  });
}

describe('renderer HealthController', () => {
  it.each(['idle', 'up'] as const)(
    'is healthy while the browser is %s',
    (state) => {
      const body = controllerWith(state).health();
      expect(body).toMatchObject({
        status: 'ok',
        service: 'renderer',
        checks: { browser: 'up' },
      });
    },
  );

  it('answers 503 once the browser has failed to start', () => {
    expect(() => controllerWith('down').health()).toThrow(
      ServiceUnavailableException,
    );
  });
});
