import { safeReturnTo } from './cookies';

describe('safeReturnTo', () => {
  it.each([
    ['/', '/'],
    ['/d/123', '/d/123'],
    ['/settings/accounts?tab=1#x', '/settings/accounts?tab=1#x'],
  ])('keeps the relative path %s', (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });

  it.each([
    ['https://evil.example/'],
    ['//evil.example/'],
    ['/\\evil.example'],
    ['javascript:alert(1)'],
    ['dashboard'],
    [''],
    ['/\n/evil'],
    ['/' + 'a'.repeat(2100)],
  ])('rejects %j', (input) => {
    expect(safeReturnTo(input)).toBe('/');
  });

  it('rejects non-strings', () => {
    expect(safeReturnTo(undefined)).toBe('/');
    expect(safeReturnTo(['/a'])).toBe('/');
    expect(safeReturnTo({ path: '/a' })).toBe('/');
  });
});
