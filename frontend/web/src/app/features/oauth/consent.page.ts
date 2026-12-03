import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  API_SCOPES,
  API_SCOPE_HINTS,
  API_SCOPE_LABELS,
  type ApiScope,
  type OAuthAuthorizationDetailsDto,
} from '@freagram/shared';
import { TriangleAlert } from 'lucide';
import { apiErrorCode } from '../../core/api/api-error';
import { OAuthApi } from '../../core/api/oauth.api';
import { AuthService } from '../../core/auth/auth.service';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LanguagePicker } from '../../core/i18n/language-picker';
import { Icon } from '../../core/ui/icon';
import { Logo } from '../../core/ui/logo';

/** Why a request cannot be answered, in words for the person. */
const PROBLEMS: Record<string, string> = {
  oauth_invalid_client: msg(
    'Freagram does not know this app, or could not read what it says about itself.',
  ),
  oauth_invalid_request: msg(
    'The app sent an incomplete or incorrect connection request.',
  ),
  oauth_invalid_scope: msg('Choose at least one thing the app may do.'),
};

/** Sends the browser on, to the app. (A seam for the tests.) */
export const navigate = {
  to(url: string): void {
    window.location.assign(url);
  },
};

/**
 * The consent page of Freagram's OAuth server: an AI app (claude.ai,
 * ChatGPT…) asks to use the person's diagrams through the MCP server, and
 * the person — signed in already — says yes or no.
 *
 * The page shows where the answer goes (the one thing an app cannot fake)
 * and lets the person choose what the app may do.
 */
@Component({
  selector: 'fg-consent-page',
  imports: [Icon, LanguagePicker, Logo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './consent.page.html',
  styleUrl: './consent.page.scss',
})
export class ConsentPage {
  private readonly api = inject(OAuthApi);
  private readonly auth = inject(AuthService);
  protected readonly t = inject(I18n).t;

  protected readonly icons = { warning: TriangleAlert };
  protected readonly scopes = API_SCOPES;
  protected readonly labels = API_SCOPE_LABELS;
  protected readonly hints = API_SCOPE_HINTS;
  protected readonly user = this.auth.user;

  protected readonly status = signal<
    'loading' | 'consent' | 'leaving' | 'error'
  >('loading');
  protected readonly details = signal<OAuthAuthorizationDetailsDto | null>(
    null,
  );
  protected readonly problem = signal<string>('');
  protected readonly chosen = signal<ReadonlySet<ApiScope>>(new Set());
  protected readonly busy = signal(false);

  protected readonly appName = computed(
    () => this.details()?.client.name ?? '',
  );

  /** The authorization request, exactly as the app sent it. */
  private readonly query = window.location.search.replace(/^\?/, '');

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const answer = await this.api.describe(this.query);
      if (answer.kind === 'redirect') {
        this.leave(answer.redirectTo);
        return;
      }
      this.details.set(answer.details);
      this.chosen.set(new Set(answer.details.requestedScopes));
      this.status.set('consent');
    } catch (error) {
      this.fail(error);
    }
  }

  /** Reading always stays: every answer the app gets shows diagrams. */
  protected toggle(scope: ApiScope, on: boolean): void {
    if (scope === 'diagrams:read') return;
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (on) next.add(scope);
      else next.delete(scope);
      next.add('diagrams:read');
      return next;
    });
  }

  protected async answer(approve: boolean): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const params = Object.fromEntries(new URLSearchParams(this.query));
      const { redirectTo } = await this.api.decide({
        ...params,
        approve,
        ...(approve && {
          scopes: API_SCOPES.filter((scope) => this.chosen().has(scope)),
        }),
      });
      this.leave(redirectTo);
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy.set(false);
    }
  }

  private leave(url: string): void {
    this.status.set('leaving');
    navigate.to(url);
  }

  private fail(error: unknown): void {
    const code = apiErrorCode(error) ?? '';
    this.problem.set(
      PROBLEMS[code] ??
        msg(
          'This connection request cannot be used. Start again from the app.',
        ),
    );
    this.status.set('error');
  }
}
