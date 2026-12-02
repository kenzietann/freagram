import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n.service';
import { ShortcutList } from '../../core/shortcuts/shortcut-list';
import { Shortcuts } from '../../core/shortcuts/shortcuts';

@Component({
  selector: 'fg-shortcuts-section',
  imports: [ShortcutList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Keyboard shortcuts') }}</h2>
      <p class="section__lead">
        {{
          t(
            'Choose the keys for what you do most. They are kept on this device. Press ? anywhere to see them.'
          )
        }}
      </p>
    </header>

    <fg-shortcut-list [editable]="true" />

    <div class="footer">
      <button
        type="button"
        class="fg-btn"
        [disabled]="!shortcuts.changed()"
        (click)="shortcuts.reset()"
      >
        {{ t('Put back every shortcut') }}
      </button>
    </div>
  `,
  styles: `
    @use './section';
    @include section.section;

    .footer {
      margin-top: var(--fg-space-6);
    }
  `,
})
export class ShortcutsSection {
  protected readonly t = inject(I18n).t;
  protected readonly shortcuts = inject(Shortcuts);
}
