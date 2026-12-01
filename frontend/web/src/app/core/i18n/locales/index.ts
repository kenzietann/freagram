/** English text → its translation. */
export type Messages = Readonly<Record<string, string>>;

export interface LocaleInfo {
  /** BCP 47, for `<html lang>` and Intl. */
  tag: string;
  /** The language's name in itself, as the menu shows it. */
  name: string;
  /** Its translations, fetched when the language is chosen (English has none). */
  load: () => Promise<Messages>;
}

export const LOCALES = {
  en: { tag: 'en', name: 'English', load: async () => ({}) },
  ja: {
    tag: 'ja',
    name: '日本語',
    load: () => import('./ja').then((m) => m.ja),
  },
  zh: {
    tag: 'zh-Hans',
    name: '简体中文',
    load: () => import('./zh').then((m) => m.zh),
  },
  ko: {
    tag: 'ko',
    name: '한국어',
    load: () => import('./ko').then((m) => m.ko),
  },
  es: {
    tag: 'es',
    name: 'Español',
    load: () => import('./es').then((m) => m.es),
  },
} as const satisfies Record<string, LocaleInfo>;

export type Locale = keyof typeof LOCALES;
export const LOCALE_IDS = Object.keys(LOCALES) as Locale[];
