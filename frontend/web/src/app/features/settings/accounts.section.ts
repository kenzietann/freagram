import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  OAUTH_PROVIDERS,
  OAUTH_PROVIDER_LABELS,
  type OAuthProvider,
  isOAuthProvider,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { ToastService } from '../../core/ui/toast';
import { oauthErrorMessage } from '../login/oauth-messages';
import { ProviderIcon } from '../login/provider-icon';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';

@Component({
  selector: 'fg-accounts-section',
  imports: [LocalDatePipe, ProviderIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Connected accounts') }}</h2>
      <p class="section__lead">
        {{
          t(
            'The accounts you can sign in with. Keep at least one connected, unless you can sign in with a password.'
          )
        }}
      </p>
    </header>

    @if (flowError(); as message) {
      <div class="fg-notice fg-notice--danger" role="alert">
        {{ t(message) }}
      </div>
    } @else if (justConnected(); as provider) {
      <div class="fg-notice fg-notice--success" role="status">
        {{ t('{provider} is now connected.', { provider: labels[provider] }) }}
      </div>
    }

    <ul class="fg-card accounts" role="list">
      @for (row of rows(); track row.provider) {
        <li class="account">
          <span class="account__icon"
            ><fg-provider-icon [provider]="row.provider"
          /></span>
          <div class="account__text">
            <span class="account__name">{{ labels[row.provider] }}</span>
            @if (row.account; as account) {
              <span class="account__meta">
                {{ account.email ?? t('Connected') }} ·
                {{
                  t('since {when}', { when: account.connectedAt | localDate })
                }}
              </span>
            } @else if (!row.enabled) {
              <span class="account__meta">{{
                t('Not enabled on this server')
              }}</span>
            } @else {
              <span class="account__meta">{{ t('Not connected') }}</span>
            }
          </div>
          @if (row.account) {
            <button
              type="button"
              class="fg-btn"
              [disabled]="!canDisconnect() || busy() === row.provider"
              [attr.aria-label]="
                t('Disconnect {provider}', { provider: labels[row.provider] })
              "
              [title]="
                canDisconnect()
                  ? ''
                  : 'Connect another account before disconnecting this one'
              "
              (click)="disconnect(row.provider)"
            >
              {{ t('Disconnect') }}
            </button>
          } @else if (row.enabled) {
            <a
              class="fg-btn fg-btn--primary"
              [href]="'/api/auth/' + row.provider + '/link'"
              [attr.aria-label]="
                t('Connect {provider}', { provider: labels[row.provider] })
              "
            >
              {{ t('Connect') }}
            </a>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    @use './section';
    @include section.section;

    .accounts {
      display: grid;
    }

    .account {
      display: flex;
      align-items: center;
      gap: var(--fg-space-4);
      padding: var(--fg-space-4) var(--fg-space-5);

      & + & {
        border-top: 1px solid var(--fg-border);
      }
    }

    .account__icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 2.5rem;
      height: 2.5rem;
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-md);
      background: var(--fg-surface);
    }

    .account__text {
      display: grid;
      flex: 1;
      min-width: 0;
    }

    .account__name {
      font-weight: 600;
    }

    .account__meta {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      overflow-wrap: anywhere;
    }
  `,
})
export class AccountsSection {
  protected readonly t = inject(I18n).t;
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly labels = OAUTH_PROVIDER_LABELS;
  protected readonly busy = signal<OAuthProvider | null>(null);
  private readonly enabled = resource({ loader: () => this.auth.providers() });

  protected readonly flowError = computed(() =>
    oauthErrorMessage(this.query()?.get('error') ?? null),
  );
  protected readonly justConnected = computed(() => {
    const provider = this.query()?.get('connected');
    return isOAuthProvider(provider) ? provider : null;
  });

  protected readonly rows = computed(() => {
    const accounts = this.auth.me()?.accounts ?? [];
    const enabled = this.enabled.value() ?? [];
    return OAUTH_PROVIDERS.map((provider) => ({
      provider,
      account: accounts.find((account) => account.provider === provider),
      enabled: enabled.includes(provider),
    }));
  });
  protected readonly canDisconnect = computed(
    () => (this.auth.me()?.accounts.length ?? 0) > 1,
  );

  protected async disconnect(provider: OAuthProvider): Promise<void> {
    const label = this.labels[provider];
    const confirmed = await this.confirm.confirm({
      title: this.t('Disconnect {provider}?', { provider: label }),
      message: this.t(
        'You will no longer be able to sign in to Freagram with {provider}. You can connect it again later.',
        { provider: label },
      ),
      confirmLabel: msg('Disconnect'),
      danger: true,
    });
    if (!confirmed) return;

    this.busy.set(provider);
    try {
      await firstValueFrom(this.http.delete(`/api/v1/me/accounts/${provider}`));
      await this.auth.load();
      this.toasts.success(
        this.t('{provider} disconnected', { provider: label }),
      );
    } catch (error) {
      this.toasts.error(apiErrorMessage(error));
    } finally {
      this.busy.set(null);
    }
  }
}
