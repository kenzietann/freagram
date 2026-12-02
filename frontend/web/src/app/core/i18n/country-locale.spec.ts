import { localeOfCountry } from './country-locale';

describe('the language of a country', () => {
  it('is ours where we speak the language people read there', () => {
    expect(localeOfCountry('JP')).toBe('ja');
    expect(localeOfCountry('kr')).toBe('ko');
    expect(localeOfCountry('TW')).toBe('zh');
    expect(localeOfCountry('MX')).toBe('es');
  });

  it('is English everywhere else', () => {
    expect(localeOfCountry('FR')).toBe('en');
    expect(localeOfCountry('ID')).toBe('en');
    expect(localeOfCountry('US')).toBe('en');
  });

  it('is not known without a country', () => {
    expect(localeOfCountry('')).toBeNull();
    expect(localeOfCountry('XX')).toBeNull();
    expect(localeOfCountry('JPN')).toBeNull();
    expect(localeOfCountry(undefined)).toBeNull();
  });
});
