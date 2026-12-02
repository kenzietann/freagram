import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  type AuthProvidersDto,
  CSRF_COOKIE_NAME,
  type MeDto,
  type OAuthProvider,
  type PasswordSignUpDto,
  type UserDto,
} from '@freagram/shared';
import { firstValueFrom } from 'rxjs';

type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; me: MeDto };

const REFRESH_LOCK = 'freagram.session-refresh';

function hasCookie(name: string): boolean {
  return document.cookie
    .split(';')
    .some((part) => part.trim().startsWith(`${name}=`));
}

/**
 * Who is signed in. The session itself lives in httpOnly cookies that
 * JavaScript cannot read; this service only mirrors what `/api/v1/me` says.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly state = signal<AuthState>({ status: 'loading' });
  private refreshInFlight: Promise<boolean> | null = null;

  readonly me = computed(() => {
    const state = this.state();
    return state.status === 'authenticated' ? state.me : null;
  });
  readonly user = computed(() => this.me()?.user ?? null);
  readonly isAuthenticated = computed(
    () => this.state().status === 'authenticated',
  );

  /** Loads the current session, if any. Runs once before the first route. */
  async load(): Promise<void> {
    try {
      const me = await firstValueFrom(this.http.get<MeDto>('/api/v1/me'));
      this.state.set({ status: 'authenticated', me });
    } catch {
      this.state.set({ status: 'anonymous' });
    }
  }

  providers(): Promise<OAuthProvider[]> {
    return firstValueFrom(
      this.http.get<AuthProvidersDto>('/api/auth/providers'),
    ).then((body) => body.providers);
  }

  /** Reflects a profile change without another round trip. */
  setUser(user: UserDto): void {
    const me = this.me();
    if (me) this.state.set({ status: 'authenticated', me: { ...me, user } });
  }

  /**
   * Exchanges the refresh cookie for a new access cookie.
   *
   * Single-flight within a tab, and serialised across tabs with the Web
   * Locks API so that two tabs never present the same refresh token at once.
   */
  refreshSession(): Promise<boolean> {
    this.refreshInFlight ??= this.runRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  /** Username or email and password. Throws the API's error when they do not match. */
  async signInWithPassword(
    identifier: string,
    password: string,
  ): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/auth/password/signin', { identifier, password }),
    );
    await this.load();
  }

  /**
   * Signs up. `pending`: nothing is made until the link mailed to the
   * address is followed. `created`: made and signed in (no email set up).
   */
  async signUpWithPassword(
    body: PasswordSignUpDto,
  ): Promise<'pending' | 'created'> {
    const answer = await firstValueFrom(
      this.http.post<{ status: 'pending' | 'created' }>(
        '/api/auth/password/signup',
        body,
      ),
    );
    if (answer.status === 'created') await this.load();
    return answer.status;
  }

  /** Makes the account from the link mailed at sign-up, and signs in. */
  async confirmSignUp(token: string, password: string): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/auth/signup/confirm', { token, password }),
    );
    await this.load();
  }

  /** Mails a reset link if the address has an account (the answer never says). */
  async forgotPassword(email: string): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/auth/password/forgot', { email }),
    );
  }

  /** Sets the new password from a reset link, and signs in with it. */
  async resetPassword(token: string, password: string): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/auth/password/reset', { token, password }),
    );
    await this.load();
  }

  /** Sets a first password, or changes it (the current one is then needed). */
  async changePassword(
    newPassword: string,
    currentPassword?: string,
  ): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/auth/password/change', {
        newPassword,
        ...(currentPassword ? { currentPassword } : {}),
      }),
    );
    await this.load();
  }

  /** Confirms an address from the link that was mailed to it. */
  async verifyEmail(token: string): Promise<void> {
    await firstValueFrom(this.http.post('/api/auth/email/verify', { token }));
    if (this.isAuthenticated()) await this.load();
  }

  /** Mails the confirmation link again. */
  async sendVerification(): Promise<'sent' | 'verified' | 'wait'> {
    const answer = await firstValueFrom(
      this.http.post<{ status: 'sent' | 'verified' | 'wait' }>(
        '/api/auth/email/verify/send',
        null,
      ),
    );
    return answer.status;
  }

  async signOut(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/auth/logout', null));
    } catch {
      // Signing out locally must always work, even offline.
    }
    this.state.set({ status: 'anonymous' });
    // Back to the front page: signing out is not a request to sign in again.
    // A full load, so nothing of the last person's diagrams stays in memory.
    window.location.assign('/');
  }

  /** The session could not be renewed: forget it and ask to sign in again. */
  async sessionExpired(): Promise<void> {
    if (!this.isAuthenticated()) return;
    this.state.set({ status: 'anonymous' });
    await this.router.navigate(['/login'], {
      queryParams: { returnTo: this.router.url, reason: 'expired' },
    });
  }

  /** After the account is deleted there is no session left to end. */
  async accountDeleted(): Promise<void> {
    this.state.set({ status: 'anonymous' });
    await this.router.navigate(['/login'], {
      queryParams: { reason: 'deleted' },
    });
  }

  private async runRefresh(): Promise<boolean> {
    // The CSRF cookie lives exactly as long as the refresh cookie. Without
    // it there is no session to renew, so do not bother the server.
    if (!hasCookie(CSRF_COOKIE_NAME)) return false;

    const attempt = async (): Promise<boolean> => {
      try {
        await firstValueFrom(this.http.post('/api/auth/refresh', null));
        return true;
      } catch {
        return false;
      }
    };
    if (typeof navigator !== 'undefined' && navigator.locks) {
      return navigator.locks.request(REFRESH_LOCK, attempt);
    }
    return attempt();
  }
}
