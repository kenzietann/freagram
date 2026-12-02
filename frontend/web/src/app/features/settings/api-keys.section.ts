import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  API_SCOPES,
  API_SCOPE_HINTS,
  API_SCOPE_LABELS,
  type ApiKeyDto,
  type ApiScope,
  type CreatedApiKeyDto,
  MAX_API_KEY_NAME_LENGTH,
} from '@freagram/shared';
import { RouterLink } from '@angular/router';
import { Check, Copy, KeyRound, TriangleAlert } from 'lucide';
import { apiErrorMessage } from '../../core/api/api-error';
import { ApiKeysApi } from '../../core/api/api-keys.api';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { Icon } from '../../core/ui/icon';
import { TimeAgoPipe } from '../../core/ui/time-ago.pipe';
import { ToastService } from '../../core/ui/toast';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';

const COPIED_FEEDBACK_MS = 2000;

/**
 * API keys: how agents and scripts sign in. A key is shown exactly once, when
 * it is created — the server keeps only a hash of it.
 */
@Component({
  selector: 'fg-api-keys-section',
  imports: [Icon, LocalDatePipe, TimeAgoPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('API keys') }}</h2>
      <p class="section__lead">
        {{
          t(
            'Keys let AI agents and scripts work with your diagrams through the REST API and the MCP server, as you. Give each agent its own key, so you can revoke one without disturbing the others.'
          )
        }}
        <a class="link" routerLink="/connect">{{ t('Connect an AI agent') }}</a>
        ·
        <a class="link" href="/api/docs" target="_blank" rel="noopener">{{
          t('API reference')
        }}</a>
      </p>
    </header>

    @if (created(); as key) {
      <section
        class="fg-card created"
        aria-labelledby="created-key-title"
        role="status"
      >
        <h3 class="created__title" id="created-key-title">
          <fg-icon [icon]="icons.key" />
          {{ t('Your new key “{name}”', { name: key.name }) }}
        </h3>
        <p class="created__warning">
          <fg-icon [icon]="icons.warning" />
          {{
            t(
              'Copy it now. This is the only time it is shown — Freagram does not store the key and cannot show it again.'
            )
          }}
        </p>
        <div class="created__row">
          <input
            #keyField
            class="fg-input created__key"
            type="text"
            readonly
            [attr.aria-label]="t('Your new API key')"
            [value]="key.key"
            (focus)="keyField.select()"
          />
          <button
            type="button"
            class="fg-btn fg-btn--primary"
            (click)="copy(key)"
          >
            <fg-icon [icon]="copied() ? icons.check : icons.copy" />
            {{ t(copied() ? 'Copied' : 'Copy') }}
          </button>
        </div>
        <div class="section__actions">
          <button type="button" class="fg-btn" (click)="dismissCreated()">
            {{ t('I have stored it') }}
          </button>
        </div>
      </section>
    }

    <form class="fg-card section__card" novalidate (submit)="create($event)">
      <h3 class="card__title">{{ t('Create a key') }}</h3>
      <div class="fg-field">
        <label class="fg-field__label" for="api-key-name">{{
          t('Name')
        }}</label>
        <input
          #nameInput
          id="api-key-name"
          class="fg-input"
          type="text"
          autocomplete="off"
          [placeholder]="t('e.g. Claude Code on my laptop')"
          aria-describedby="api-key-name-hint"
          [maxLength]="maxNameLength"
          [value]="name()"
          (input)="name.set(nameInput.value); createError.set(null)"
        />
        <span class="fg-field__hint" id="api-key-name-hint">
          {{
            t(
              'What will use this key. Changes it makes show up in version history as “name (API)”.'
            )
          }}
        </span>
      </div>

      <fieldset class="scopes">
        <legend class="fg-field__label">{{ t('What the key may do') }}</legend>
        @for (scope of scopes; track scope) {
          <label class="scope">
            <input
              #box
              type="checkbox"
              [checked]="chosen().has(scope)"
              (change)="toggle(scope, box.checked)"
            />
            <span>
              <strong>{{ t(labels[scope]) }}</strong>
              <code class="scope__id">{{ scope }}</code>
              <span class="scope__hint">{{ t(hints[scope]) }}</span>
            </span>
          </label>
        }
      </fieldset>

      <p class="fg-field__error" role="alert">{{ t(createError()) }}</p>
      <div class="section__actions">
        <button
          type="submit"
          class="fg-btn fg-btn--primary"
          [disabled]="creating()"
        >
          @if (creating()) {
            <span class="fg-spinner" aria-hidden="true"></span>
          }
          {{ t('Create key') }}
        </button>
      </div>
    </form>

    <section aria-labelledby="api-keys-list-title">
      <h3 class="card__title list-title" id="api-keys-list-title">
        {{ t('Your keys') }}
      </h3>
      @switch (status()) {
        @case ('loading') {
          <div class="fg-card state" role="status">
            <span class="fg-spinner" aria-hidden="true"></span>
            <span class="fg-visually-hidden">{{
              t('Loading your API keys')
            }}</span>
          </div>
        }
        @case ('error') {
          <div class="fg-notice fg-notice--danger" role="alert">
            <span>
              {{ t('Could not load your API keys.') }}
              <button type="button" class="link" (click)="load()">
                {{ t('Try again') }}
              </button>
            </span>
          </div>
        }
        @default {
          @if (keys().length === 0) {
            <p class="fg-card state">
              {{
                t(
                  'No keys yet. Without a key, nothing but you in this browser can reach your diagrams.'
                )
              }}
            </p>
          } @else {
            <ul class="fg-card keys" role="list">
              @for (key of keys(); track key.id) {
                <li class="key">
                  <div class="key__text">
                    <span class="key__name">{{ key.name }}</span>
                    <span class="key__meta">
                      <code>{{ key.prefix }}_…</code>
                      ·
                      {{
                        t('created {when}', { when: key.createdAt | localDate })
                      }}
                      ·
                      @if (key.lastUsedAt) {
                        {{
                          t('last used {when}', {
                            when: key.lastUsedAt | timeAgo,
                          })
                        }}
                      } @else {
                        {{ t('never used') }}
                      }
                    </span>
                    <span class="key__scopes">
                      @for (scope of key.scopes; track scope) {
                        <span class="fg-badge">{{ t(labels[scope]) }}</span>
                      }
                    </span>
                  </div>
                  <button
                    type="button"
                    class="fg-btn fg-btn--danger-ghost"
                    [attr.aria-label]="
                      t('Revoke the key {name}', { name: key.name })
                    "
                    [disabled]="revoking() === key.id"
                    (click)="revoke(key)"
                  >
                    {{ t('Revoke') }}
                  </button>
                </li>
              }
            </ul>
          }
        }
      }
    </section>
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

    .card__title {
      font-size: var(--fg-text-md);
      font-weight: 600;
    }

    .list-title {
      margin-bottom: var(--fg-space-3);
    }

    .fg-field__error:empty {
      display: none;
    }

    // --- The key that was just created ---------------------------------------
    .created {
      display: grid;
      gap: var(--fg-space-3);
      padding: var(--fg-space-5);
      border-color: var(--fg-primary);
    }

    .created__title {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      font-size: var(--fg-text-md);
      font-weight: 600;
    }

    .created__warning {
      display: flex;
      align-items: flex-start;
      gap: var(--fg-space-2);
      padding: var(--fg-space-3);
      border-radius: var(--fg-radius-md);
      background: var(--fg-warning-soft);
      color: var(--fg-text);

      fg-icon {
        flex: none;
        margin-top: 2px;
        color: var(--fg-warning);
      }
    }

    .created__row {
      display: flex;
      flex-wrap: wrap;
      gap: var(--fg-space-2);
    }

    .created__key {
      flex: 1 1 16rem;
      min-width: 0;
      font-family: var(--fg-font-mono);
      font-size: var(--fg-text-sm);
    }

    // --- Scopes --------------------------------------------------------------
    .scopes {
      display: grid;
      gap: var(--fg-space-3);
      margin: 0;
      padding: 0;
      border: 0;

      legend {
        padding: 0;
        margin-bottom: var(--fg-space-2);
      }
    }

    .scope {
      display: flex;
      align-items: flex-start;
      gap: var(--fg-space-3);
      cursor: pointer;

      input {
        flex: none;
        width: 1rem;
        height: 1rem;
        margin: 3px 0 0;
        accent-color: var(--fg-primary);
      }

      strong {
        font-weight: 600;
      }
    }

    .scope__id {
      margin-inline-start: var(--fg-space-2);
      color: var(--fg-text-muted);
      font-family: var(--fg-font-mono);
      font-size: var(--fg-text-xs);
    }

    .scope__hint {
      display: block;
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    // --- List ----------------------------------------------------------------
    .state {
      display: grid;
      place-items: center;
      min-height: 5rem;
      padding: var(--fg-space-5);
      color: var(--fg-text-muted);
      text-align: center;
    }

    .keys {
      display: grid;
    }

    .key {
      display: flex;
      align-items: center;
      gap: var(--fg-space-4);
      padding: var(--fg-space-4) var(--fg-space-5);

      & + & {
        border-top: 1px solid var(--fg-border);
      }
    }

    .key__text {
      display: grid;
      flex: 1;
      gap: var(--fg-space-1);
      min-width: 0;
    }

    .key__name {
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .key__meta {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);

      code {
        font-family: var(--fg-font-mono);
      }
    }

    .key__scopes {
      display: flex;
      flex-wrap: wrap;
      gap: var(--fg-space-1);
    }
  `,
})
export class ApiKeysSection {
  protected readonly t = inject(I18n).t;
  private readonly api = inject(ApiKeysApi);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  private readonly nameInput =
    viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly keyField =
    viewChild<ElementRef<HTMLInputElement>>('keyField');

  protected readonly icons = {
    key: KeyRound,
    warning: TriangleAlert,
    copy: Copy,
    check: Check,
  };
  protected readonly scopes = API_SCOPES;
  protected readonly labels = API_SCOPE_LABELS;
  protected readonly hints = API_SCOPE_HINTS;
  protected readonly maxNameLength = MAX_API_KEY_NAME_LENGTH;

  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly keys = signal<ApiKeyDto[]>([]);

  protected readonly name = signal('');
  /** Reading is the least a key is good for; writing is opt-in. */
  protected readonly chosen = signal<ReadonlySet<ApiScope>>(
    new Set<ApiScope>(['diagrams:read']),
  );
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  /** The key that was just created — held in memory only, until dismissed. */
  protected readonly created = signal<CreatedApiKeyDto | null>(null);
  protected readonly copied = signal(false);
  protected readonly revoking = signal<string | null>(null);

  private readonly chosenScopes = computed(() =>
    API_SCOPES.filter((scope) => this.chosen().has(scope)),
  );

  constructor() {
    void this.load();
    // When a new key appears, bring it into view with the key selected,
    // ready to copy. (The field only exists once the page has redrawn.)
    effect(() => {
      const field = this.keyField()?.nativeElement;
      if (!field) return;
      field.focus();
      field.select();
    });
  }

  protected async load(): Promise<void> {
    this.status.set('loading');
    try {
      this.keys.set(await this.api.list());
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }

  /**
   * A key that changes or shares diagrams also reads them (the server adds
   * it anyway): ticking either ticks reading, and unticking reading unticks
   * them.
   */
  protected toggle(scope: ApiScope, on: boolean): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (on) {
        next.add(scope);
        if (scope !== 'diagrams:read') next.add('diagrams:read');
      } else {
        next.delete(scope);
        if (scope === 'diagrams:read') {
          next.delete('diagrams:write');
          next.delete('diagrams:share');
        }
      }
      return next;
    });
    this.createError.set(null);
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    if (this.creating()) return;
    const name = this.name().trim();
    if (!name) {
      this.createError.set(
        msg('Give the key a name, so you can recognise it later.'),
      );
      this.nameInput()?.nativeElement.focus();
      return;
    }
    const scopes = this.chosenScopes();
    if (scopes.length === 0) {
      this.createError.set('Choose at least one thing the key may do.');
      return;
    }

    this.creating.set(true);
    this.createError.set(null);
    try {
      const key = await this.api.create({ name, scopes });
      this.created.set(key);
      this.copied.set(false);
      const { key: _secret, ...listed } = key;
      this.keys.update((keys) => [listed, ...keys]);
      this.name.set('');
    } catch (error) {
      this.createError.set(
        apiErrorMessage(error, msg('Could not create the key.')),
      );
    } finally {
      this.creating.set(false);
    }
  }

  protected async copy(key: CreatedApiKeyDto): Promise<void> {
    try {
      await navigator.clipboard.writeText(key.key);
      this.copied.set(true);
      this.toasts.success(msg('Key copied'));
      setTimeout(() => this.copied.set(false), COPIED_FEEDBACK_MS);
    } catch {
      this.toasts.error(
        msg('Could not copy. Select the key and copy it by hand.'),
      );
    }
  }

  protected dismissCreated(): void {
    this.created.set(null);
    this.nameInput()?.nativeElement.focus();
  }

  protected async revoke(key: ApiKeyDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: this.t('Revoke “{name}”?', { name: key.name }),
      message: msg(
        'Whatever uses this key stops working immediately. This cannot be undone — you would have to create a new key and set it up again.',
      ),
      confirmLabel: msg('Revoke key'),
      danger: true,
    });
    if (!confirmed) return;
    this.revoking.set(key.id);
    try {
      await this.api.revoke(key.id);
      this.keys.update((keys) => keys.filter((item) => item.id !== key.id));
      if (this.created()?.id === key.id) this.created.set(null);
      this.toasts.success(this.t('“{name}” revoked', { name: key.name }));
      this.nameInput()?.nativeElement.focus();
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not revoke the key.')),
      );
    } finally {
      this.revoking.set(null);
    }
  }
}
