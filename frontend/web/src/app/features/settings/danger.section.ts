import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AiSettings } from '../../core/ai/ai-settings';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { ToastService } from '../../core/ui/toast';
import { I18n, msg } from '../../core/i18n/i18n.service';

@Component({
  selector: 'fg-danger-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Delete account') }}</h2>
      <p class="section__lead">
        {{ t('Permanently remove your account and everything in it.') }}
      </p>
    </header>

    <div class="fg-card section__card danger">
      <p>
        {{
          t(
            'Deleting your account removes your profile, every diagram and folder you own, their version history, share links and API keys. People you collaborate with lose access to your diagrams.'
          )
        }}
        <strong>{{ t('This cannot be undone.') }}</strong>
      </p>
      <div class="section__actions">
        <button
          type="button"
          class="fg-btn fg-btn--danger"
          [disabled]="deleting()"
          (click)="deleteAccount()"
        >
          @if (deleting()) {
            <span class="fg-spinner" aria-hidden="true"></span>
          }
          {{ t('Delete my account…') }}
        </button>
      </div>
    </div>
  `,
  styles: `
    @use './section';
    @include section.section;

    .danger {
      border-color: color-mix(in srgb, var(--fg-danger) 45%, var(--fg-border));
    }
  `,
})
export class DangerSection {
  protected readonly t = inject(I18n).t;
  private readonly auth = inject(AuthService);
  private readonly ai = inject(AiSettings);
  private readonly http = inject(HttpClient);
  private readonly confirm = inject(ConfirmService);
  private readonly toasts = inject(ToastService);

  protected readonly deleting = signal(false);

  protected async deleteAccount(): Promise<void> {
    const email = this.auth.user()?.email;
    if (!email) return;
    const confirmed = await this.confirm.confirm({
      title: msg('Delete your account?'),
      message: msg(
        'Your account and all of its data will be deleted immediately. This cannot be undone.',
      ),
      confirmLabel: msg('Delete account'),
      danger: true,
      typeToConfirm: email,
    });
    if (!confirmed) return;

    this.deleting.set(true);
    try {
      await firstValueFrom(this.http.delete('/api/v1/me'));
      // Nothing of the account is left here either: the Anthropic key it
      // kept in this browser goes with it.
      this.ai.removeKey();
      await this.auth.accountDeleted();
    } catch (error) {
      this.toasts.error(apiErrorMessage(error));
    } finally {
      this.deleting.set(false);
    }
  }
}
