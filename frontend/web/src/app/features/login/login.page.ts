import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  OAUTH_PROVIDER_LABELS,
  type OAuthProvider,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PRIVACY_ACCEPTED_PARAM,
} from '@freagram/shared';
import { apiErrorCode } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LanguagePicker } from '../../core/i18n/language-picker';
import { Logo } from '../../core/ui/logo';
import { oauthErrorMessage } from './oauth-messages';
import { ProviderIcon } from './provider-icon';

const REASON_MESSAGES: Record<string, string> = {
  expired: msg('Your session expired. Sign in again to continue.'),
  deleted: msg('Your account and all of its data have been deleted.'),
};

/** What the API's refusal means, in words for the person. */
const PASSWORD_ERRORS: Record<string, string> = {
  invalid_credentials: msg('That username or email and password do not match.'),
  email_taken: msg(
    'There is already an account with this email. Sign in instead.',
  ),
  username_taken: msg('This username is taken. Try another one.'),
  confirm_email_first: msg(
    'Confirm your email address first: follow the link we sent when you signed up.',
  ),
  signup_mail_wait: msg(
    'An email went to this address a short while ago. Look for it, spam included, or try again later.',
  ),
};

/** Same rule the API applies: only same-site relative paths. */
function safeReturnTo(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value.includes('\\') ? null : value;
}

/** Signing in (`/login`) and creating an account (`/signup`): one sheet. */
@Component({
  selector: 'fg-login-page',
  imports: [LanguagePicker, Logo, ProviderIcon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);

  /** From the route's data. */
  readonly mode = input<'signin' | 'signup'>('signin');
  protected readonly signingUp = computed(() => this.mode() === 'signup');

  protected readonly providers = resource({
    loader: () => this.auth.providers(),
  });

  protected readonly oauthError = computed(() => {
    const message = oauthErrorMessage(this.query()?.get('error') ?? null);
    return message && this.t(message);
  });
  protected readonly notice = computed(() => {
    const message = REASON_MESSAGES[this.query()?.get('reason') ?? ''];
    return message ? this.t(message) : null;
  });
  private readonly returnTo = computed(() =>
    safeReturnTo(this.query()?.get('returnTo') ?? null),
  );
  /** The other page keeps where the visitor was heading. */
  protected readonly carry = computed(() => {
    const returnTo = this.returnTo();
    return returnTo ? { returnTo } : {};
  });

  protected readonly labels = OAUTH_PROVIDER_LABELS;
  protected readonly minPassword = PASSWORD_MIN_LENGTH;
  protected readonly maxPassword = PASSWORD_MAX_LENGTH;

  protected readonly busy = signal(false);
  /** Where the confirmation link went, once a sign-up waits for it. */
  protected readonly sentTo = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  /** The privacy policy box, on the sign-up page. */
  protected readonly agreed = signal(false);
  /** A Google or GitHub sign-up came back for want of the box. */
  protected readonly privacyAsked = computed(
    () => this.query()?.get('error') === 'privacy_required',
  );

  /**
   * The API was unreachable. If it is back, the visitor may well still be
   * signed in — a reload lets the app find that out before showing buttons.
   */
  protected retry(): void {
    window.location.reload();
  }

  /** A full-page navigation: the API redirects to the provider. */
  protected signInUrl(provider: OAuthProvider): string {
    const query = new URLSearchParams();
    const returnTo = this.returnTo();
    if (returnTo) query.set('returnTo', returnTo);
    // Lets a first Google or GitHub sign-in make an account (see the API).
    if (this.signingUp() && this.agreed()) {
      query.set(PRIVACY_ACCEPTED_PARAM, 'accepted');
    }
    return `/api/auth/${provider}` + (query.size ? `?${query}` : '');
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '');

    this.busy.set(true);
    this.formError.set(null);
    try {
      if (this.signingUp()) {
        const status = await this.auth.signUpWithPassword({
          name: value('name'),
          username: value('username').trim().toLowerCase(),
          email: value('email'),
          password: value('password'),
          acceptPrivacy: data.get('acceptPrivacy') === 'on',
        });
        if (status === 'pending') {
          this.sentTo.set(value('email').trim());
          return;
        }
      } else {
        await this.auth.signInWithPassword(
          value('identifier'),
          value('password'),
        );
      }
      await this.router.navigateByUrl(this.returnTo() ?? '/');
    } catch (error) {
      this.formError.set(this.describe(error));
    } finally {
      this.busy.set(false);
    }
  }

  private describe(error: unknown): string {
    const known = PASSWORD_ERRORS[apiErrorCode(error) ?? ''];
    if (known) return this.t(known);
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return this.t(
          'Cannot reach Freagram. Check your connection and try again.',
        );
      }
      if (error.status === 429) {
        return this.t('Too many attempts. Wait a minute, then try again.');
      }
      if (error.status === 400) {
        return this.t('Check the fields and try again.');
      }
    }
    return this.t('Something went wrong. Please try again.');
  }
}
