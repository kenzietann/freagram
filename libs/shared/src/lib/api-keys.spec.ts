import { API_KEY_PATTERN, apiKeyPrefixOf } from './api-keys';

describe('API key format', () => {
  const secret = 'A'.repeat(43);

  it('is a prefix, an underscore and a 43-character secret', () => {
    expect(API_KEY_PATTERN.test(`fgAb12Cd34Ef_${secret}`)).toBe(true);
    expect(apiKeyPrefixOf(`fgAb12Cd34Ef_${secret}`)).toBe('fgAb12Cd34Ef');
  });

  it('allows the URL-safe alphabet in the secret, underscores included', () => {
    const key = `fg0123456789_${'a_b-'.repeat(10)}abc`;
    expect(apiKeyPrefixOf(key)).toBe('fg0123456789');
  });

  it.each([
    '',
    'fgAb12Cd34Ef',
    `fgAb12Cd34Ef_${'A'.repeat(42)}`,
    `fgAb12Cd34Ef_${'A'.repeat(44)}`,
    `xxAb12Cd34Ef_${secret}`,
    `fgAb12Cd34_${secret}`,
    `fgAb12Cd34Ef_${'A'.repeat(42)}!`,
    ` fgAb12Cd34Ef_${secret}`,
    `fgAb12Cd34Ef_${secret}\n`,
  ])('rejects %j', (value) => {
    expect(apiKeyPrefixOf(value)).toBeNull();
  });
});
