import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  type OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@freagram/shared';
import { apiErrorCode } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { I18n } from '../../core/i18n/i18n.service';
import { LanguagePicker } from '../../core/i18n/language-picker';
import { Logo } from '../../core/ui/logo';

type Mode = 'forgot' | 'reset' | 'confirm' | 'verify';

/**
 * The pages a mailed link opens, and the one that asks for it:
 *  - `/forgot-password`: an address, for a reset link;
 *  - `/reset-password?token=`: a new password;
 *  - `/confirm-signup?token=`: makes the account a sign-up waited for, with
 *    the password chosen then;
 *  - `/verify-email?token=`: confirms the address of an existing account.
 */
@Component({
  selector: 'fg-account-link-page',
  imports: [LanguagePicker, Logo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './login.page.scss',
  template: `
    <div class="login">
      <header class="top">
        <a
          class="top__brand"
          routerLink="/"
          [attr.aria-label]="t('Freagram, home')"
        >
          <fg-logo [size]="28" [wordmark]="true" />
        </a>
        <fg-language-picker class="top__language" [quiet]="true" />
      </header>

      <main class="panel">
        <div class="panel__inner">
          @switch (mode()) {
            @case ('forgot') {
              <h1 class="panel__title">{{ t('Forgot your password?') }}</h1>
              @if (done()) {
                <div class="sent" role="status">
                  <p class="sent__title">{{ t('Check your inbox') }}</p>
                  <p>
                    {{
                      t(
                        'If an account has this address, we sent it a link to choose a new password. It works once, within an hour.'
                      )
                    }}
                  </p>
                </div>
              } @else {
                <p class="panel__lead">
                  {{
                    t(
                      'Type the email address of your account. We send it a link to choose a new password.'
                    )
                  }}
                </p>
                <form class="form" novalidate (submit)="forgot($event)">
                  <div class="fg-field">
                    <label class="fg-field__label" for="forgot-email">{{
                      t('Email')
                    }}</label>
                    <input
                      class="fg-input"
                      id="forgot-email"
                      type="email"
                      name="email"
                      autocomplete="email"
                      required
                      maxlength="320"
                    />
                  </div>
                  @if (error(); as message) {
                    <div class="fg-notice fg-notice--danger" role="alert">
                      {{ message }}
                    </div>
                  }
                  <button
                    type="submit"
                    class="fg-btn fg-btn--primary fg-btn--lg fg-btn--block"
                    [disabled]="busy()"
                  >
                    {{ t('Send the link') }}
                  </button>
                </form>
              }
              <p class="switch">
                <a routerLink="/login">{{ t('Back to signing in') }}</a>
              </p>
            }

            @case ('reset') {
              <h1 class="panel__title">{{ t('Choose a new password') }}</h1>
              <p class="panel__lead">
                {{
                  t(
                    'Every other session of your account is signed out when you save it.'
                  )
                }}
              </p>
              <form class="form" novalidate (submit)="reset($event)">
                <div class="fg-field">
                  <label class="fg-field__label" for="reset-password">{{
                    t('New password')
                  }}</label>
                  <input
                    class="fg-input"
                    id="reset-password"
                    type="password"
                    name="password"
                    autocomplete="new-password"
                    required
                    [attr.minlength]="minPassword"
                    [attr.maxlength]="maxPassword"
                    aria-describedby="reset-hint"
                  />
                  <span class="fg-field__hint" id="reset-hint">
                    {{ t('At least {n} characters.', { n: minPassword }) }}
                  </span>
                </div>
                @if (error(); as message) {
                  <div class="fg-notice fg-notice--danger" role="alert">
                    {{ message }}
                  </div>
                }
                <button
                  type="submit"
                  class="fg-btn fg-btn--primary fg-btn--lg fg-btn--block"
                  [disabled]="busy()"
                >
                  {{ t('Save and sign in') }}
                </button>
              </form>
            }

            @case ('confirm') {
              <h1 class="panel__title">{{ t('Create your account') }}</h1>
              <p class="panel__lead">
                {{
                  t(
                    'Type the password you chose when you signed up. It shows that the sign-up was yours.'
                  )
                }}
              </p>
              <form class="form" novalidate (submit)="confirm($event)">
                <div class="fg-field">
                  <label class="fg-field__label" for="confirm-password">{{
                    t('Password')
                  }}</label>
                  <input
                    class="fg-input"
                    id="confirm-password"
                    type="password"
                    name="password"
                    autocomplete="current-password"
                    required
                    [attr.maxlength]="maxPassword"
                  />
                </div>
                @if (error(); as message) {
                  <div class="fg-notice fg-notice--danger" role="alert">
                    {{ message }}
                  </div>
                }
                <button
                  type="submit"
                  class="fg-btn fg-btn--primary fg-btn--lg fg-btn--block"
                  [disabled]="busy() || !hasToken()"
                >
                  {{ t('Create account') }}
                </button>
              </form>
              <p class="switch">
                <a routerLink="/signup">{{ t('Sign up again') }}</a>
              </p>
            }

            @default {
              <h1 class="panel__title">{{ t('Confirming your address') }}</h1>
              @if (error(); as message) {
                <div class="fg-notice fg-notice--danger" role="alert">
                  {{ message }}
                </div>
                <p class="switch">
                  <a routerLink="/settings/password">{{
                    t('Send a new link from Settings')
                  }}</a>
                </p>
              } @else if (done()) {
                <div class="sent" role="status">
                  <p class="sent__title">
                    {{ t('Your address is confirmed.') }}
                  </p>
                </div>
                <p class="switch">
                  <a routerLink="/">{{ t('Go to your diagrams') }}</a>
                </p>
              } @else {
                <div class="panel__loading" role="status">
                  <span class="fg-spinner" aria-hidden="true"></span>
                  <span class="fg-visually-hidden">{{ t('One moment…') }}</span>
                </div>
              }
            }
          }
        </div>
      </main>
    </div>
  `,
})
export class AccountLinkPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly t = inject(I18n).t;

  /** From the route's data, and the link's query. */
  readonly mode = input.required<Mode>();
  readonly token = input<string>();

  protected readonly minPassword = PASSWORD_MIN_LENGTH;
  protected readonly maxPassword = PASSWORD_MAX_LENGTH;
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly hasToken = computed(
    () => (this.token() ?? '').length >= 20,
  );

  ngOnInit(): void {
    const mode = this.mode();
    if (
      (mode === 'reset' || mode === 'confirm' || mode === 'verify') &&
      !this.hasToken()
    ) {
      this.error.set(
        this.t('This link is not complete. Open it again from the email.'),
      );
      return;
    }
    if (mode === 'verify') void this.run(() => this.verify());
  }

  protected confirm(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const password = String(new FormData(form).get('password') ?? '');
    void this.run(async () => {
      await this.auth.confirmSignUp(this.token() ?? '', password);
      await this.router.navigateByUrl('/');
    });
  }

  private async verify(): Promise<void> {
    await this.auth.verifyEmail(this.token() ?? '');
    this.done.set(true);
  }

  protected forgot(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const email = String(new FormData(form).get('email') ?? '');
    void this.run(async () => {
      await this.auth.forgotPassword(email);
      this.done.set(true);
    });
  }

  protected reset(event: SubmitEvent): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity()) return;
    const password = String(new FormData(form).get('password') ?? '');
    void this.run(async () => {
      await this.auth.resetPassword(this.token() ?? '', password);
      await this.router.navigateByUrl('/');
    });
  }

  private async run(work: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await work();
    } catch (error) {
      this.error.set(this.describe(error));
    } finally {
      this.busy.set(false);
    }
  }

  private describe(error: unknown): string {
    if (apiErrorCode(error) === 'wrong_password') {
      return this.t(
        'That is not the password you chose when you signed up. Try again.',
      );
    }
    if (apiErrorCode(error) === 'link_invalid') {
      return this.t(
        'This link has expired or was already used. Ask for a new one.',
      );
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return this.t(
          'Cannot reach Freagram. Check your connection and try again.',
        );
      }
      if (error.status === 429) {
        return this.t('Too many attempts. Wait a minute, then try again.');
      }
      if (error.status === 400)
        return this.t('Check the fields and try again.');
      if (error.status === 409) {
        return this.t(
          'There is already an account with this email. Sign in instead.',
        );
      }
      if (error.status === 503) {
        return this.t(
          'Signing up is not available right now. Try again in a few minutes.',
        );
      }
    }
    return this.t('Something went wrong. Please try again.');
  }
}
