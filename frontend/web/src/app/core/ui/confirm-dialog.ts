import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { focusOrigin } from './dialog-focus';
import { I18n } from '../i18n/i18n.service';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
  /** Require the user to type this exact text before confirming. */
  typeToConfirm?: string;
}

@Component({
  selector: 'fg-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fg-dialog">
      <div class="fg-dialog__header">
        <h2 class="fg-dialog__title" id="confirm-title">{{ t(data.title) }}</h2>
      </div>
      <div class="fg-dialog__body">
        <p id="confirm-message">{{ t(data.message) }}</p>
        @if (data.typeToConfirm; as expected) {
          <label class="fg-field">
            <span class="fg-field__label">
              @let confirmParts = i18n.parts('Type {*} to confirm');
              {{ confirmParts[0] }}<strong>{{ expected }}</strong
              >{{ confirmParts[1] }}
            </span>
            <input
              #typedField
              class="fg-input"
              type="text"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              [value]="typed()"
              (input)="typed.set(typedField.value)"
            />
          </label>
        }
      </div>
      <div class="fg-dialog__footer">
        <button type="button" class="fg-btn" (click)="ref.close(false)">
          {{ t(data.cancelLabel ?? 'Cancel') }}
        </button>
        <button
          type="button"
          class="fg-btn"
          [class.fg-btn--danger]="data.danger"
          [class.fg-btn--primary]="!data.danger"
          [disabled]="!canConfirm()"
          (click)="ref.close(true)"
        >
          {{ t(data.confirmLabel) }}
        </button>
      </div>
    </div>
  `,
})
export class ConfirmDialog {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly data = inject<ConfirmOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly typed = signal('');
  protected readonly canConfirm = computed(
    () => !this.data.typeToConfirm || this.typed() === this.data.typeToConfirm,
  );
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(Dialog);

  /** Resolves to true only if the user explicitly confirms. */
  async confirm(options: ConfirmOptions): Promise<boolean> {
    const ref = this.dialog.open<boolean>(ConfirmDialog, {
      data: options,
      backdropClass: 'fg-dialog-backdrop',
      panelClass: 'fg-dialog-panel',
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'confirm-title',
      ariaDescribedBy: 'confirm-message',
      role: options.danger ? 'alertdialog' : 'dialog',
      // Destructive dialogs start on "Cancel" so Enter never destroys data.
      autoFocus: options.typeToConfirm ? 'input' : 'first-tabbable',
    });
    return (await firstValueFrom(ref.closed)) === true;
  }
}
