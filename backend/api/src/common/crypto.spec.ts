import {
  deriveKey,
  hmacSha256,
  randomToken,
  safeEqual,
  sha256Hex,
} from './crypto';

describe('crypto helpers', () => {
  it('generates unique url-safe tokens', () => {
    const a = randomToken();
    const b = randomToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('hashes with sha256', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('derives different keys for different purposes', () => {
    const secret = 's'.repeat(32);
    expect(deriveKey(secret, 'csrf')).not.toBe(deriveKey(secret, 'state'));
    expect(deriveKey(secret, 'csrf')).toBe(deriveKey(secret, 'csrf'));
  });

  it('compares in constant time and handles length mismatch', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('produces stable hmacs', () => {
    expect(hmacSha256('k', 'v')).toBe(hmacSha256('k', 'v'));
    expect(hmacSha256('k', 'v')).not.toBe(hmacSha256('k2', 'v'));
  });
});
