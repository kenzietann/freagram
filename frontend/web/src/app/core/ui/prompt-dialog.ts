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

export interface PromptOptions {
  title: string;
  label: string;
  value?: string;
  placeholder?: string;
  confirmLabel: string;
  maxLength: number;
}

@Component({
  selector: 'fg-prompt-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="fg-dialog" (submit)="submit($event)" novalidate>
      <div class="fg-dialog__header">
        <h2 class="fg-dialog__title" id="prompt-title">{{ t(data.title) }}</h2>
      </div>
      <div class="fg-dialog__body">
        <div class="fg-field">
          <label class="fg-field__label" for="prompt-input">{{
            data.label
          }}</label>
          <input
            #field
            id="prompt-input"
            class="fg-input"
            type="text"
            autocomplete="off"
            cdkFocusInitial
            [placeholder]="t(data.placeholder)"
            [maxLength]="data.maxLength"
            [value]="value()"
            (input)="value.set(field.value)"
            (focus)="field.select()"
          />
        </div>
      </div>
      <div class="fg-dialog__footer">
        <button type="button" class="fg-btn" (click)="ref.close()">
          {{ t('Cancel') }}
        </button>
        <button
          type="submit"
          class="fg-btn fg-btn--primary"
          [disabled]="!valid()"
        >
          {{ t(data.confirmLabel) }}
        </button>
      </div>
    </form>
  `,
})
export class PromptDialog {
  protected readonly t = inject(I18n).t;
  protected readonly data = inject<PromptOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly value = signal(this.data.value ?? '');
  protected readonly valid = computed(() => this.value().trim().length > 0);

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.valid()) this.ref.close(this.value().trim());
  }
}

@Injectable({ providedIn: 'root' })
export class PromptService {
  private readonly dialog = inject(Dialog);

  /** Asks for one line of text. Resolves to null if the user cancels. */
  async prompt(options: PromptOptions): Promise<string | null> {
    const ref = this.dialog.open<string>(PromptDialog, {
      data: options,
      backdropClass: 'fg-dialog-backdrop',
      panelClass: 'fg-dialog-panel',
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'prompt-title',
      autoFocus: '#prompt-input',
    });
    return (await firstValueFrom(ref.closed)) ?? null;
  }
}
