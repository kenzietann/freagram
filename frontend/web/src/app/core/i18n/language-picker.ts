import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { Languages } from 'lucide';
import { Icon } from '../ui/icon';
import { I18n } from './i18n.service';
import { LOCALES, LOCALE_IDS, type Locale } from './locales';

/** Which language the interface speaks. A plain select: every device knows it. */
@Component({
  selector: 'fg-language-picker',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="picker" [class.picker--quiet]="quiet()">
      <fg-icon [icon]="icon" [size]="16" />
      <span class="fg-visually-hidden">{{ i18n.t('Language') }}</span>
      <select
        class="picker__select"
        [value]="i18n.locale()"
        (change)="choose($event)"
      >
        @for (id of ids; track id) {
          <option
            [value]="id"
            [attr.lang]="locales[id].tag"
            [selected]="id === i18n.locale()"
          >
            {{ locales[id].name }}
          </option>
        }
      </select>
    </label>
  `,
  styles: `
    .picker {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-1);
      min-height: 2rem;
      padding-left: var(--fg-space-2);
      border: 1px solid var(--fg-border-input);
      background: var(--fg-surface);
      color: var(--fg-text);
      font-size: var(--fg-text-sm);

      &:hover {
        border-color: var(--fg-rule);
      }

      &:focus-within {
        outline: 2px solid var(--fg-focus-ring);
      }
    }

    // On a dark strip, like the sign-in page's table.
    .picker--quiet {
      border-color: currentColor;
      background: transparent;
      color: inherit;
    }

    .picker__select {
      appearance: none;
      min-height: 2rem;
      padding: 0 calc(var(--fg-space-3) + 0.75rem) 0 var(--fg-space-1);
      border: 0;
      // An arrow, so it reads as a list to choose from (as .fg-select does).
      background:
        linear-gradient(45deg, transparent 50%, currentColor 50%)
          calc(100% - var(--fg-space-3) - 5px) 55% / 5px 5px no-repeat,
        linear-gradient(135deg, currentColor 50%, transparent 50%)
          calc(100% - var(--fg-space-3)) 55% / 5px 5px no-repeat;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;

      &:focus-visible {
        outline: none;
      }

      option {
        background: var(--fg-surface);
        color: var(--fg-text);
      }
    }
  `,
})
export class LanguagePicker {
  protected readonly t = inject(I18n).t;
  protected readonly i18n = inject(I18n);
  protected readonly locales = LOCALES;
  protected readonly ids = LOCALE_IDS;
  protected readonly icon = Languages;
  /** Inherit the colour around it instead of drawing a field. */
  readonly quiet = input(false);

  protected choose(event: Event): void {
    this.i18n.set((event.target as HTMLSelectElement).value as Locale);
  }
}
