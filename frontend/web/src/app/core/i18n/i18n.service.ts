import { Injectable, computed, effect, signal } from '@angular/core';
import { countryLocale } from './country-locale';
import { LOCALES, type Locale, type Messages } from './locales';
import { importFresh } from '../update/fresh-import';

/** Remembered per device, like the light or dark theme. */
export const LOCALE_STORAGE_KEY = 'freagram.locale';

/**
 * Marks an English text that is shown later through `t()` (a label in a
 * list, a toast). It changes nothing; it lets the language check find it.
 */
export const msg = (text: string): string => text;

export type MessageParams = Readonly<
  Record<string, string | number | null | undefined>
>;

function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && value in LOCALES;
}

/** The language chosen on this device before, if any. */
function savedLocale(): Locale | null {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(saved) ? saved : null;
  } catch {
    return null; // No storage.
  }
}

/** The first language of the browser we speak, else English. */
function browserLocale(): Locale {
  const wanted =
    typeof navigator === 'undefined'
      ? []
      : (navigator.languages ?? [navigator.language]);
  for (const tag of wanted) {
    const lower = (tag ?? '').toLowerCase();
    if (isLocale(lower)) return lower;
    const base = lower.split('-')[0];
    if (base === 'zh') return 'zh';
    if (isLocale(base)) return base;
  }
  return 'en';
}

function fill(text: string, params?: MessageParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    params[name] == null ? whole : String(params[name]),
  );
}

/**
 * The words of the interface, in the language chosen.
 *
 * Messages are keyed by their English text, so the English interface needs
 * no table and a missing translation shows English rather than a key. Calls
 * read a signal: a template that uses `t()` follows a change of language at
 * once. `scripts/check-i18n.mjs` checks that every language has every text.
 */
@Injectable({ providedIn: 'root' })
export class I18n {
  /** A choice made on this device; otherwise the country decides (load()). */
  private saved = savedLocale();
  readonly locale = signal<Locale>(this.saved ?? browserLocale());
  /** The translations of the language in use, once they have arrived. */
  private readonly messages = signal<Messages>({});
  private loading: Promise<void> | null = null;
  /** For Intl formatters: dates, numbers, "3 hours ago". */
  readonly tag = computed(() => LOCALES[this.locale()].tag);

  constructor() {
    effect(() => {
      document.documentElement.lang = this.tag();
    });
  }

  /** Translates an English text; `{name}` is replaced from `params`. */
  readonly t = (
    text: string | null | undefined,
    params?: MessageParams,
  ): string => (text ? fill(this.messages()[text] ?? text, params) : '');

  /**
   * A translated sentence cut where `{*}` stands, for markup in the middle of
   * it: `{{ p[0] }}<code>…</code>{{ p[1] }}`. The translation may move the
   * mark to wherever its grammar wants it.
   */
  readonly parts = (text: string, params?: MessageParams): string[] => {
    const [before, ...after] = this.t(text, params).split('{*}');
    return [before, after.join('')];
  };

  /**
   * Fetches the chosen language's translations. Awaited before the first
   * page is drawn (see app.config.ts), so nothing flashes in English.
   */
  load(): Promise<void> {
    this.loading ??= this.start();
    return this.loading;
  }

  /**
   * Someone who has not chosen gets the language of the country they are in,
   * or English where we do not speak it. Where the country is not known, the
   * browser's languages decide.
   */
  private async start(): Promise<void> {
    if (!this.saved) {
      const local = await countryLocale();
      // (Unless a language was chosen while the server was asked.)
      if (local && !this.saved && local !== this.locale())
        this.locale.set(local);
    }
    await this.fetch(this.locale());
  }

  private async fetch(locale: Locale): Promise<void> {
    try {
      const messages = await importFresh(() => LOCALES[locale].load());
      // (Another language may have been chosen meanwhile.)
      if (this.locale() === locale) this.messages.set(messages);
    } catch {
      // Offline, or a stale build: English rather than nothing.
    }
  }

  set(locale: Locale): void {
    this.saved = locale;
    this.loading = this.fetch(locale);
    this.locale.set(locale);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Storage unavailable: the choice still applies for this visit.
    }
  }
}
