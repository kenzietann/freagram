import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  resource,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OAUTH_PROVIDER_LABELS, type OAuthProvider } from '@freagram/shared';
import { AuthService } from '../../core/auth/auth.service';
import { Logo } from '../../core/ui/logo';
import { oauthErrorMessage } from './oauth-messages';
import { ProviderIcon } from './provider-icon';

const REASON_MESSAGES: Record<string, string> = {
  expired: 'Your session expired. Sign in again to continue.',
  deleted: 'Your account and all of its data have been deleted.',
};

/** Same rule the API applies: only same-site relative paths. */
function safeReturnTo(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value.includes('\\') ? null : value;
}

@Component({
  selector: 'fg-login-page',
  imports: [Logo, ProviderIcon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly providers = resource({
    loader: () => this.auth.providers(),
  });

  protected readonly error = computed(() =>
    oauthErrorMessage(this.query()?.get('error') ?? null),
  );
  protected readonly notice = computed(
    () => REASON_MESSAGES[this.query()?.get('reason') ?? ''] ?? null,
  );
  private readonly returnTo = computed(() =>
    safeReturnTo(this.query()?.get('returnTo') ?? null),
  );

  protected readonly labels = OAUTH_PROVIDER_LABELS;
  /**
   * The API was unreachable. If it is back, the visitor may well still be
   * signed in — a reload lets the app find that out before showing buttons.
   */
  protected retry(): void {
    window.location.reload();
  }

  /** A full-page navigation: the API redirects to the provider. */
  protected signInUrl(provider: OAuthProvider): string {
    const returnTo = this.returnTo();
    return (
      `/api/auth/${provider}` +
      (returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : '')
    );
  }
}
