import type { Request } from 'express';
import { routeOf } from './api-exception.filter';

const request = (route?: unknown): Request =>
  ({
    method: 'GET',
    path: '/api/v1/shared/SECRET-TOKEN-OF-A-SHARE-LINK',
    route,
  }) as unknown as Request;

describe('routeOf', () => {
  it('names the route as it is declared, not as it was called', () => {
    expect(routeOf(request({ path: '/api/v1/shared/:token' }))).toBe(
      '/api/v1/shared/:token',
    );
  });

  it('never falls back on the address that was called', () => {
    // Nothing matched (or the framework did not say): no path is better
    // than one with somebody's token or id in it.
    for (const route of [undefined, null, {}, { path: 42 }]) {
      const named = routeOf(request(route));
      expect(named).toBe('(no route)');
      expect(named).not.toContain('SECRET');
    }
  });
});
