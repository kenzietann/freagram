import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { API_SCOPE_LABELS, type OAuthConnectionDto } from '@freagram/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { OAuthApi } from '../../core/api/oauth.api';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { TimeAgoPipe } from '../../core/ui/time-ago.pipe';
import { ToastService } from '../../core/ui/toast';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';

/**
 * The AI apps connected by signing in (claude.ai, ChatGPT…), and the way to
 * disconnect one: its access stops at once.
 */
@Component({
  selector: 'fg-connected-apps-section',
  imports: [LocalDatePipe, TimeAgoPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('Connected apps') }}</h2>
      <p class="section__lead">
        {{
          t(
            'AI apps you connected by signing in, such as claude.ai or ChatGPT. They work with your diagrams through the MCP server, as you, until you disconnect them.'
          )
        }}
        <a class="link" routerLink="/connect">{{ t('Connect an AI agent') }}</a>
      </p>
    </header>

    @switch (status()) {
      @case ('loading') {
        <div class="fg-card state" role="status">
          <span class="fg-spinner" aria-hidden="true"></span>
          <span class="fg-visually-hidden">{{
            t('Loading your connected apps')
          }}</span>
        </div>
      }
      @case ('error') {
        <div class="fg-notice fg-notice--danger" role="alert">
          <span>
            {{ t('Could not load your connected apps.') }}
            <button type="button" class="link" (click)="load()">
              {{ t('Try again') }}
            </button>
          </span>
        </div>
      }
      @default {
        @if (apps().length === 0) {
          <p class="fg-card state">{{ t('No apps connected.') }}</p>
        } @else {
          <ul class="fg-card apps" role="list">
            @for (app of apps(); track app.id) {
              <li class="app">
                <div class="app__text">
                  <span class="app__name">{{ app.clientName }}</span>
                  <span class="app__meta">
                    <code>{{ app.redirectHost }}</code>
                    ·
                    {{
                      t('connected {when}', { when: app.createdAt | localDate })
                    }}
                    ·
                    @if (app.lastUsedAt) {
                      {{
                        t('last used {when}', {
                          when: app.lastUsedAt | timeAgo,
                        })
                      }}
                    } @else {
                      {{ t('never used') }}
                    }
                  </span>
                  <span class="app__scopes">
                    @for (scope of app.scopes; track scope) {
                      <span class="fg-badge">{{ t(labels[scope]) }}</span>
                    }
                  </span>
                </div>
                <button
                  type="button"
                  class="fg-btn fg-btn--danger-ghost"
                  [attr.aria-label]="
                    t('Disconnect {name}', { name: app.clientName })
                  "
                  [disabled]="disconnecting() === app.id"
                  (click)="disconnect(app)"
                >
                  {{ t('Disconnect') }}
                </button>
              </li>
            }
          </ul>
        }
      }
    }
  `,
  styles: `
    @use './section';
    @include section.section;

    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--fg-primary);
      font: inherit;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }

    .state {
      display: grid;
      place-items: center;
      min-height: 5rem;
      padding: var(--fg-space-5);
      color: var(--fg-text-muted);
      text-align: center;
    }

    .apps {
      display: grid;
    }

    .app {
      display: flex;
      align-items: center;
      gap: var(--fg-space-4);
      padding: var(--fg-space-4) var(--fg-space-5);

      & + & {
        border-top: 1px solid var(--fg-border);
      }
    }

    .app__text {
      display: grid;
      flex: 1;
      gap: var(--fg-space-1);
      min-width: 0;
    }

    .app__name {
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .app__meta {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);

      code {
        font-family: var(--fg-font-mono);
      }
    }

    .app__scopes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--fg-space-1);
    }
  `,
})
export class ConnectedAppsSection {
  protected readonly t = inject(I18n).t;
  private readonly api = inject(OAuthApi);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly labels = API_SCOPE_LABELS;
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly apps = signal<OAuthConnectionDto[]>([]);
  protected readonly disconnecting = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.apps.set(await this.api.connections());
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  protected async disconnect(app: OAuthConnectionDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: this.t('Disconnect “{name}”?', { name: app.clientName }),
      message: msg(
        'The app loses access to your diagrams at once. To use it with Freagram again, connect it again from the app.',
      ),
      confirmLabel: msg('Disconnect'),
      danger: true,
    });
    if (!confirmed) return;
    this.disconnecting.set(app.id);
    try {
      await this.api.disconnect(app.id);
      this.apps.update((apps) => apps.filter((item) => item.id !== app.id));
      this.toasts.success(msg('App disconnected'));
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not disconnect the app.')),
      );
    } finally {
      this.disconnecting.set(null);
    }
  }
}
