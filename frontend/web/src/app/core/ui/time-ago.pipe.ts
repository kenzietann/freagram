import { Pipe, type PipeTransform, inject } from '@angular/core';
import { I18n } from '../i18n/i18n.service';

const UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

const formatters = new Map<string, Intl.RelativeTimeFormat>();
function formatterFor(locale: string): Intl.RelativeTimeFormat {
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    formatters.set(locale, formatter);
  }
  return formatter;
}

/** "3 hours ago", "yesterday", "in 5 days" — in the language given. */
export function timeAgo(
  value: string | Date,
  now = Date.now(),
  locale = 'en',
  justNow = 'just now',
): string {
  const elapsed = new Date(value).getTime() - now;
  for (const [unit, ms] of UNITS) {
    if (Math.abs(elapsed) >= ms) {
      return formatterFor(locale).format(Math.round(elapsed / ms), unit);
    }
  }
  return justNow;
}

/** Impure: follows the clock and a change of language. */
@Pipe({ name: 'timeAgo', pure: false })
export class TimeAgoPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(value: string | Date): string {
    return timeAgo(value, Date.now(), this.i18n.tag(), this.i18n.t('just now'));
  }
}
