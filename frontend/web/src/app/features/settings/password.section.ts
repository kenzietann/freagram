import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@freagram/shared';
import { apiErrorCode } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { I18n } from '../../core/i18n/i18n.service';
import { ToastService } from '../../core/ui/toast';

/**
 * Setting a first password (for somebody who signed up with Google or
 * GitHub), changing it, and confirming the account's email address.
 */
@Component({
  selector: 'fg-password-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Password') }}</h2>
      <p class="section__lead">
        {{
          t(
            'Sign in with your email address or username and a password, as well as with Google or GitHub.'
          )
        }}
      </p>
    </header>

    @if (auth.user(); as user) {
      <form
        class="fg-card section__card form"
        novalidate
        (submit)="save($event)"
      >
        <h3 class="card__title">
          {{
            user.hasPassword ? t('Change your password') : t('Set a password')
          }}
        </h3>
        @if (!user.hasPassword) {
          <p class="hint">
            {{
              t(
                'Your account has no password yet: you sign in with {how}. With one, you can also sign in with {email}.',
                {
                  how: t('Google or GitHub'),
                  email: user.email,
                }
              )
            }}
          </p>
        }
        @if (user.hasPassword) {
          <div class="fg-field">
            <label class="fg-field__label" for="current-password">{{
              t('Current password')
            }}</label>
            <input
              class="fg-input"
              id="current-password"
              type="password"
              name="current"
              autocomplete="current-password"
              required
              [attr.maxlength]="maxPassword"
            />
          </div>
        }
        <div class="fg-field">
          <label class="fg-field__label" for="new-password">{{
            t('New password')
          }}</label>
          <input
            class="fg-input"
            id="new-password"
            type="password"
            name="password"
            autocomplete="new-password"
            required
            [attr.minlength]="minPassword"
            [attr.maxlength]="maxPassword"
            aria-describedby="new-password-hint"
          />
          <span class="fg-field__hint" id="new-password-hint">
            {{ t('At least {n} characters.', { n: minPassword }) }}
            @if (user.hasPassword) {
              {{
                t(
                  'Your other sessions are signed out and your API keys are revoked.'
                )
              }}
            }
          </span>
        </div>
        @if (error(); as message) {
          <div class="fg-notice fg-notice--danger" role="alert">
            {{ message }}
          </div>
        }
        <div class="section__actions">
          <button
            type="submit"
            class="fg-btn fg-btn--primary"
            [disabled]="busy()"
          >
            @if (busy()) {
              <span class="fg-spinner" aria-hidden="true"></span>
            }
            {{ user.hasPassword ? t('Change password') : t('Set password') }}
          </button>
        </div>
      </form>

      <section class="fg-card section__card" aria-labelledby="email-title">
        <h3 class="card__title" id="email-title">{{ t('Email address') }}</h3>
        <p class="address">
          <span>{{ user.email }}</span>
          @if (user.emailVerified) {
            <span class="fg-badge">{{ t('Confirmed') }}</span>
          } @else {
            <span class="fg-badge fg-badge--danger">{{
              t('Not confirmed')
            }}</span>
          }
        </p>
        @if (!user.emailVerified) {
          <p class="hint">
            {{
              t(
                'Diagrams shared with this address reach your account once you confirm it is yours.'
              )
            }}
          </p>
          <div class="section__actions">
            <button
              type="button"
              class="fg-btn"
              [disabled]="sending()"
              (click)="sendLink()"
            >
              {{ t('Send the confirmation link') }}
            </button>
          </div>
          <p class="hint" role="status">{{ sent() }}</p>
        }
      </section>
    }
  `,
  styles: `
    @use './section';
    @include section.section;

    .card__title {
      font-size: var(--fg-text-lg);
    }

    .form {
      display: grid;
      gap: var(--fg-space-4);

      .fg-field {
        max-width: 24rem;
      }
    }

    .hint {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .address {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--fg-space-2);
      font-weight: 600;
    }
  `,
})
export class PasswordSection {
  protected readonly auth = inject(AuthService);
  protected readonly t = inject(I18n).t;
  private readonly toasts = inject(ToastService);

  protected readonly minPassword = PASSWORD_MIN_LENGTH;
  protected readonly maxPassword = PASSWORD_MAX_LENGTH;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly sent = signal('');

  protected async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    if (!form.reportValidity() || this.busy()) return;
    const data = new FormData(form);
    const had = this.auth.user()?.hasPassword ?? false;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.changePassword(
        String(data.get('password') ?? ''),
        had ? String(data.get('current') ?? '') : undefined,
      );
      form.reset();
      this.toasts.success(
        had
          ? this.t(
              'Password changed. Your other sessions are signed out and your API keys are revoked.',
            )
          : this.t('Password set. You can now sign in with it too.'),
      );
    } catch (error) {
      const code = apiErrorCode(error);
      this.error.set(
        code === 'wrong_password'
          ? this.t('The current password is not right.')
          : code === 'same_password'
            ? this.t('That is the password you have now. Choose another.')
            : error instanceof HttpErrorResponse && error.status === 429
              ? this.t('Too many attempts. Wait a minute, then try again.')
              : this.t('Something went wrong. Please try again.'),
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async sendLink(): Promise<void> {
    this.sending.set(true);
    try {
      const status = await this.auth.sendVerification();
      this.sent.set(
        status === 'wait'
          ? this.t(
              'A link was sent a moment ago. Wait a minute before asking again.',
            )
          : status === 'verified'
            ? this.t('Your address is confirmed.')
            : this.t('We sent a link to {email}.', {
                email: this.auth.user()?.email ?? '',
              }),
      );
    } catch {
      this.sent.set(this.t('Something went wrong. Please try again.'));
    } finally {
      this.sending.set(false);
    }
  }
}
