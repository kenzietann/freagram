import type { Locale } from './locales';

/** Where each language we speak is the language people read. */
const LOCALES_OF_COUNTRIES: Readonly<Record<string, Locale>> = {
  JP: 'ja',
  CN: 'zh',
  TW: 'zh',
  HK: 'zh',
  MO: 'zh',
  KR: 'ko',
  ...Object.fromEntries(
    [
      'ES',
      'MX',
      'AR',
      'CO',
      'PE',
      'VE',
      'CL',
      'EC',
      'GT',
      'CU',
      'BO',
      'DO',
      'HN',
      'PY',
      'SV',
      'NI',
      'CR',
      'PA',
      'UY',
      'PR',
      'GQ',
    ].map((country) => [country, 'es' as const]),
  ),
};

/**
 * The language for someone in a country (ISO 3166 alpha-2, as Cloudflare
 * names it): ours where we speak the country's language, English elsewhere.
 * Null when the country is not known, such as on a local server.
 */
export function localeOfCountry(country: unknown): Locale | null {
  if (typeof country !== 'string') return null;
  const code = country.trim().toUpperCase();
  // XX: Cloudflare could not tell; T1: Tor.
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX') return null;
  return LOCALES_OF_COUNTRIES[code] ?? 'en';
}

/** Asks the server which country this visit comes from. */
export async function countryLocale(timeoutMs = 1500): Promise<Locale | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch('/country', {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    if (!response.headers.get('content-type')?.includes('json')) return null;
    const body: unknown = await response.json();
    return localeOfCountry(
      body && typeof body === 'object' && 'country' in body
        ? body.country
        : null,
    );
  } catch {
    // Offline, slow, or a server that does not know: the browser decides.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
