import request, { type Test } from 'supertest';
import type { TestApp } from './test-app';
import type { TestUser } from './harness';

/** Requests authenticated with an API key instead of a browser session. */
export interface KeyClient {
  key: string;
  id: string;
  prefix: string;
  get(path: string): Test;
  post(path: string, body?: object): Test;
  patch(path: string, body?: object): Test;
  put(path: string, body?: object): Test;
  delete(path: string): Test;
}

export function keyClient(
  testApp: TestApp,
  key: string,
  details: { id?: string; prefix?: string } = {},
): KeyClient {
  const send = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    body?: object,
  ) => {
    const call = request(testApp.app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${key}`);
    return body === undefined ? call : call.send(body);
  };
  return {
    key,
    id: details.id ?? '',
    prefix: details.prefix ?? '',
    get: (path) => send('get', path),
    post: (path, body) => send('post', path, body),
    patch: (path, body) => send('patch', path, body),
    put: (path, body) => send('put', path, body),
    delete: (path) => send('delete', path),
  };
}

/** Creates a key for the user (through the API, as the settings page does). */
export async function createApiKey(
  testApp: TestApp,
  user: TestUser,
  scopes: string[] = ['diagrams:read', 'diagrams:write', 'diagrams:share'],
  name = 'Test agent',
): Promise<KeyClient> {
  const response = await user.post('/api/v1/api-keys', { name, scopes });
  if (response.status !== 201) {
    throw new Error(`Could not create an API key: ${response.status}`);
  }
  return keyClient(testApp, response.body.key as string, {
    id: response.body.id as string,
    prefix: response.body.prefix as string,
  });
}
