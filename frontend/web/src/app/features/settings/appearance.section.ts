import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Monitor, Moon, Sun } from 'lucide';
import {
  type ThemePreference,
  ThemeService,
} from '../../core/theme/theme.service';
import { Icon } from '../../core/ui/icon';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LanguagePicker } from '../../core/i18n/language-picker';

@Component({
  selector: 'fg-appearance-section',
  imports: [Icon, LanguagePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Appearance') }}</h2>
      <p class="section__lead">
        {{
          t('Choose how Freagram looks on this device. The canvas follows it.')
        }}
      </p>
    </header>

    <fieldset class="themes">
      <legend class="fg-visually-hidden">{{ t('Theme') }}</legend>
      @for (option of options; track option.value) {
        <label
          class="theme"
          [class.is-selected]="theme.preference() === option.value"
        >
          <input
            class="theme__input"
            type="radio"
            name="theme"
            [value]="option.value"
            [checked]="theme.preference() === option.value"
            (change)="theme.set(option.value)"
          />
          <span
            class="theme__preview"
            [attr.data-preview]="option.value"
            aria-hidden="true"
          >
            <span class="theme__bar"></span>
            <span class="theme__node"></span>
            <span class="theme__node theme__node--accent"></span>
          </span>
          <span class="theme__label">
            <fg-icon [icon]="option.icon" />
            {{ t(option.label) }}
          </span>
          <span class="theme__hint">{{ t(option.hint) }}</span>
        </label>
      }
    </fieldset>

    <div class="language">
      <h3 class="language__title">{{ t('Language') }}</h3>
      <p class="language__hint">
        {{
          t(
            'The language of the interface on this device. Diagrams stay as they are written.'
          )
        }}
      </p>
      <fg-language-picker />
    </div>
  `,
  styles: `
    @use './section';
    @include section.section;

    .language {
      display: grid;
      justify-items: start;
      gap: var(--fg-space-2);
      margin-top: var(--fg-space-8);
      padding-top: var(--fg-space-6);
      border-top: 1px solid var(--fg-border);
    }

    .language__title {
      font-size: var(--fg-text-lg);
      font-weight: 700;
    }

    .language__hint {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .themes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: var(--fg-space-4);
      margin: 0;
      padding: 0;
      border: 0;
    }

    .theme {
      position: relative;
      display: grid;
      gap: var(--fg-space-2);
      padding: var(--fg-space-3);
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-lg);
      background: var(--fg-surface);
      cursor: pointer;
      transition: border-color var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        border-color: var(--fg-border-strong);
      }

      &.is-selected {
        border-color: var(--fg-primary);
        box-shadow: inset 0 0 0 1px var(--fg-primary);
      }

      &:has(:focus-visible) {
        outline: 2px solid var(--fg-focus-ring);
        outline-offset: 2px;
      }
    }

    // The real radio button covers the whole card: invisible, but it is what
    // receives the click, the focus and the arrow keys.
    .theme__input {
      position: absolute;
      inset: 0;
      z-index: 1;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    // A small picture of each print: the blueline and the blueprint. (Drawn
    // in each theme's own colours, which is why they are not tokens: a
    // token is whatever theme the page is in.)
    .theme__preview {
      --_bg: #eef1f9;
      --_surface: #f8fafe;
      --_line: #1e33cc;
      --_primary: #1e33cc;

      position: relative;
      display: block;
      height: 5.5rem;
      border: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--_bg);
      overflow: hidden;

      &[data-preview='dark'] {
        --_bg: #06101f;
        --_surface: #0b1b33;
        --_line: #8fd3ff;
        --_primary: #9dd6ff;
      }

      // System: half light, half dark.
      &[data-preview='system'] {
        background: linear-gradient(105deg, #eef1f9 50%, #06101f 50%);
      }
    }

    .theme__bar {
      position: absolute;
      inset: 0 0 auto;
      height: 0.875rem;
      border-bottom: 1px solid var(--_line);
      background: var(--_surface);
    }

    .theme__node {
      position: absolute;
      left: 14%;
      top: 42%;
      width: 30%;
      height: 26%;
      border: 1.5px solid var(--_line);
      background: var(--_surface);

      &--accent {
        left: 56%;
        top: 56%;
        border-color: var(--_primary);
        background: var(--_primary);
      }
    }

    .theme__label {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      font-weight: 600;
    }

    .theme__hint {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }
  `,
})
export class AppearanceSection {
  protected readonly t = inject(I18n).t;
  protected readonly theme = inject(ThemeService);
  protected readonly options: ReadonlyArray<{
    value: ThemePreference;
    label: string;
    hint: string;
    icon: typeof Sun;
  }> = [
    {
      value: 'light',
      label: msg('Light'),
      hint: msg('Bright surfaces'),
      icon: Sun,
    },
    {
      value: 'dark',
      label: msg('Dark'),
      hint: msg('Easier on the eyes at night'),
      icon: Moon,
    },
    {
      value: 'system',
      label: msg('System'),
      hint: msg('Follow this device'),
      icon: Monitor,
    },
  ];
}
