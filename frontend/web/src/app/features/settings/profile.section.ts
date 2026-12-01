import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MAX_TITLE_LENGTH, type UserDto } from '@freagram/shared';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { Avatar } from '../../core/ui/avatar';
import { ToastService } from '../../core/ui/toast';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';

@Component({
  selector: 'fg-profile-section',
  imports: [Avatar, LocalDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Profile') }}</h2>
      <p class="section__lead">
        {{ t('How you appear to people you share diagrams with.') }}
      </p>
    </header>

    @if (auth.user(); as user) {
      <form class="fg-card section__card" (submit)="save($event)" novalidate>
        <div class="identity">
          <fg-avatar [name]="user.name" [src]="user.avatarUrl" [size]="56" />
          <div>
            <div class="identity__email">{{ user.email }}</div>
            <div class="identity__meta">
              {{
                user.hasPassword
                  ? t('Member since {when}.', {
                      when: user.createdAt | localDate: 'long',
                    })
                  : t(
                      'Member since {when}. Your picture and email come from your sign-in provider.',
                      {
                        when: user.createdAt | localDate: 'long',
                      }
                    )
              }}
            </div>
          </div>
        </div>

        <div class="fg-field">
          <label class="fg-field__label" for="profile-name">{{
            t('Display name')
          }}</label>
          <input
            #nameField
            id="profile-name"
            class="fg-input"
            type="text"
            autocomplete="name"
            [maxLength]="maxLength"
            [value]="name()"
            [attr.aria-invalid]="error() ? 'true' : null"
            [attr.aria-describedby]="error() ? 'profile-name-error' : null"
            (input)="name.set(nameField.value); error.set(null)"
          />
          @if (error(); as message) {
            <span
              class="fg-field__error"
              id="profile-name-error"
              role="alert"
              >{{ t(message) }}</span
            >
          }
        </div>

        <div class="section__actions">
          <button
            type="submit"
            class="fg-btn fg-btn--primary"
            [disabled]="!canSave()"
          >
            @if (saving()) {
              <span class="fg-spinner" aria-hidden="true"></span>
            }
            {{ t('Save changes') }}
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    @use './section';
    @include section.section;

    .identity {
      display: flex;
      align-items: center;
      gap: var(--fg-space-4);
    }

    .identity__email {
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .identity__meta {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .fg-field {
      max-width: 24rem;
    }
  `,
})
export class ProfileSection {
  protected readonly t = inject(I18n).t;
  protected readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly toasts = inject(ToastService);

  protected readonly maxLength = MAX_TITLE_LENGTH;
  protected readonly name = signal(this.auth.user()?.name ?? '');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly canSave = computed(() => {
    const trimmed = this.name().trim();
    return (
      !this.saving() && trimmed.length > 0 && trimmed !== this.auth.user()?.name
    );
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canSave()) return;
    this.saving.set(true);
    try {
      const user = await firstValueFrom(
        this.http.patch<UserDto>('/api/v1/me', { name: this.name().trim() }),
      );
      this.auth.setUser(user);
      this.name.set(user.name);
      this.toasts.success(msg('Profile updated'));
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
