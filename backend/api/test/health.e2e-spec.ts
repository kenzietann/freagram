import request from 'supertest';
import { type TestApp, createTestApp } from './support/test-app';

describe('Health (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('GET /api/health/live answers without dependencies', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/health/live')
      .expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /api/health reports the database as up', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'api',
      checks: { database: 'up' },
    });
  });

  it('sends security headers and hides the framework', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/health/live')
      .expect(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['content-security-policy']).toBeDefined();
  });

  it('answers unknown routes with a JSON 404', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/definitely-not-a-route')
      .expect(404);
    expect(response.body.statusCode).toBe(404);
  });
});
