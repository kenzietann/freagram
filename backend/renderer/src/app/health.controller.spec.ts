import { HealthController } from './health.controller';

describe('renderer HealthController', () => {
  it('identifies the service', () => {
    const body = new HealthController().health();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('renderer');
  });
});
