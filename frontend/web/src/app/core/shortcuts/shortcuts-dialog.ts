import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { X } from 'lucide';
import { I18n } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { ShortcutList } from './shortcut-list';

/** Every keyboard shortcut at a glance (`?`). */
@Component({
  selector: 'fg-shortcuts-dialog',
  imports: [Icon, ShortcutList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fg-dialog">
      <div class="fg-dialog__header">
        <div>
          <h2 class="fg-dialog__title" id="shortcuts-title">
            {{ t('Keyboard shortcuts') }}
          </h2>
          <p class="lead" id="shortcuts-lead">
            {{
              t(
                'Work without reaching for the mouse. You can change any of these keys.'
              )
            }}
          </p>
        </div>
        <button
          type="button"
          class="fg-btn fg-btn--ghost fg-btn--icon"
          [attr.aria-label]="t('Close')"
          (click)="ref.close()"
        >
          <fg-icon [icon]="icons.close" />
        </button>
      </div>
      <div class="fg-dialog__body">
        <fg-shortcut-list />
      </div>
      <div class="fg-dialog__footer">
        <button
          type="button"
          class="fg-btn fg-btn--ghost"
          (click)="go('/guide')"
        >
          {{ t('Open the user guide') }}
        </button>
        <button
          type="button"
          class="fg-btn"
          (click)="go('/settings/shortcuts')"
        >
          {{ t('Change shortcuts') }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .lead {
      margin-top: var(--fg-space-1);
      color: var(--fg-text-muted);
    }
  `,
})
export class ShortcutsDialog {
  protected readonly t = inject(I18n).t;
  protected readonly ref = inject(DialogRef);
  private readonly router = inject(Router);
  protected readonly icons = { close: X };

  protected go(url: string): void {
    this.ref.close();
    void this.router.navigateByUrl(url);
  }
}
