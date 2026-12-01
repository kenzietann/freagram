import { looksLikeEmail, roleAtLeast, strongerRole } from './sharing';

describe('roleAtLeast', () => {
  it('orders viewer < editor < owner', () => {
    expect(roleAtLeast('owner', 'editor')).toBe(true);
    expect(roleAtLeast('editor', 'editor')).toBe(true);
    expect(roleAtLeast('editor', 'viewer')).toBe(true);
    expect(roleAtLeast('viewer', 'editor')).toBe(false);
    expect(roleAtLeast('editor', 'owner')).toBe(false);
  });
});

describe('strongerRole', () => {
  it('picks the role that allows more', () => {
    expect(strongerRole('viewer', 'editor')).toBe('editor');
    expect(strongerRole('editor', 'viewer')).toBe('editor');
    expect(strongerRole('viewer', 'viewer')).toBe('viewer');
  });

  it('copes with one or both missing', () => {
    expect(strongerRole(null, 'viewer')).toBe('viewer');
    expect(strongerRole('editor', undefined)).toBe('editor');
    expect(strongerRole(null, null)).toBeNull();
  });
});

describe('looksLikeEmail', () => {
  it.each([
    'ada@example.com',
    '  ada.lovelace+diagrams@mail.example.co.uk ',
    'a@b.io',
    "o'brien@example.ie",
    'user_name-1@sub.domain.dev',
  ])('accepts %j', (value) => {
    expect(looksLikeEmail(value)).toBe(true);
  });

  it.each([
    '',
    'ada',
    'ada@',
    '@example.com',
    'ada@example',
    'ada@@example.com',
    'ada lovelace@example.com',
    'ada@exam ple.com',
    'ada@example..com',
    'ada@example.c',
    'ada@example.com, grace@example.com',
    'Ada <ada@example.com>',
    `${'a'.repeat(320)}@example.com`,
  ])('rejects %j', (value) => {
    expect(looksLikeEmail(value)).toBe(false);
  });
});
