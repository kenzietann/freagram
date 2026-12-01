import { Pipe, type PipeTransform, inject } from '@angular/core';
import { I18n } from './i18n.service';

const STYLES = {
  date: { dateStyle: 'medium' },
  long: { dateStyle: 'long' },
  datetime: { dateStyle: 'medium', timeStyle: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

const formats = new Map<string, Intl.DateTimeFormat>();

/** A date the way the chosen language writes it: `| localDate: 'datetime'`. */
@Pipe({ name: 'localDate', pure: false })
export class LocalDatePipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(
    value: string | Date | null | undefined,
    style: keyof typeof STYLES = 'date',
  ): string {
    if (value == null) return '';
    const key = `${this.i18n.tag()}|${style}`;
    let format = formats.get(key);
    if (!format) {
      format = new Intl.DateTimeFormat(this.i18n.tag(), STYLES[style]);
      formats.set(key, format);
    }
    return format.format(new Date(value));
  }
}
