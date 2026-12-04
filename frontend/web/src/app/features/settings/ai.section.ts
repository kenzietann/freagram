import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CircleCheck, ExternalLink, ShieldCheck } from 'lucide';
import { AI_PROVIDERS, type AiProviderId } from '../../core/ai/ai-providers';
import { AiSettings, keyProblem } from '../../core/ai/ai-settings';
import { AssistantError, DiagramAssistant } from '../../core/ai/assistant';
import { Icon } from '../../core/ui/icon';
import { ToastService } from '../../core/ui/toast';
import { I18n, msg } from '../../core/i18n/i18n.service';

/** What checking the key with the provider came to. */
type Check =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'works'; message: string }
  | { state: 'failed'; message: string };

/**
 * Which AI provider answers, the person's own key for it, and the model.
 *
 * Nothing on this page goes to Freagram's server: the key is kept in this
 * browser (`AiSettings`), and "Check" asks the provider directly.
 */
@Component({
  selector: 'fg-ai-section',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="section__header">
      <h2 class="section__title">{{ t('AI assistant') }}</h2>
      <p class="section__lead">
        {{
          t(
            'Let an AI model draft and change diagrams for you, with your own API key from the provider you choose. The assistant is the prompt box on the canvas of every diagram you can edit.'
          )
        }}
      </p>
    </header>

    @let provider = settings.providerInfo();
    <section class="fg-card section__card" aria-labelledby="ai-provider-title">
      <h3 class="card__title" id="ai-provider-title">{{ t('Provider') }}</h3>
      <fieldset class="models providers">
        <legend class="fg-visually-hidden">{{ t('Who answers') }}</legend>
        @for (option of providers; track option.id) {
          <label
            class="model"
            [class.is-selected]="settings.provider() === option.id"
          >
            <input
              class="model__input"
              type="radio"
              name="ai-provider"
              [value]="option.id"
              [checked]="settings.provider() === option.id"
              (change)="chooseProvider(option.id)"
            />
            <span class="model__name">
              {{ option.name }}
              @if (hasKeyFor(option.id)) {
                <span class="fg-badge">{{ t('Key saved') }}</span>
              }
            </span>
            <!-- Breaks only after a dot, never inside a word. -->
            <code class="model__id">
              @for (part of hostParts(option.baseUrl); track $index) {
                <span>{{ part }}</span
                ><wbr />
              }
            </code>
          </label>
        }
      </fieldset>
    </section>

    <section class="fg-card section__card" aria-labelledby="ai-key-title">
      <h3 class="card__title" id="ai-key-title">
        {{ t('Your {provider} API key', { provider: provider.name }) }}
      </h3>

      @if (settings.maskedKey(); as masked) {
        <div class="saved">
          <p class="saved__key">
            <fg-icon [icon]="icons.saved" />
            <span>
              {{ t('A key is saved in this browser:') }}
              <code>{{ masked }}</code>
            </span>
          </p>
          <div class="section__actions">
            <button
              type="button"
              class="fg-btn"
              [disabled]="checking()"
              (click)="checkKey()"
            >
              @if (checking()) {
                <span class="fg-spinner" aria-hidden="true"></span>
              }
              {{ t('Check key') }}
            </button>
            <button
              type="button"
              class="fg-btn fg-btn--danger-ghost"
              (click)="remove()"
            >
              {{ t('Remove key') }}
            </button>
          </div>
        </div>
      }

      <!-- Said aloud when it changes: the outcome of "Check key". -->
      @let checked = check();
      <p class="check" role="status" [attr.data-state]="checked.state">
        @if (checked.state === 'running') {
          {{ t('Asking {provider}…', { provider: provider.name }) }}
        } @else if (checked.state === 'works' || checked.state === 'failed') {
          {{ t(checked.message) }}
        }
      </p>

      <form class="form" (submit)="save($event)" novalidate>
        <div class="fg-field">
          <label class="fg-field__label" for="ai-key">
            {{
              t(settings.hasKey() ? 'Replace it with another key' : 'API key')
            }}
          </label>
          <!-- A password field so that the key is not shown on screen; the
               attributes ask password managers not to offer to keep it. -->
          <input
            #keyField
            id="ai-key"
            class="fg-input key"
            type="password"
            [attr.name]="provider.id + '-api-key'"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore
            [placeholder]="provider.keyHint"
            [value]="draft()"
            [attr.aria-invalid]="error() ? 'true' : null"
            [attr.aria-describedby]="
              error() ? 'ai-key-hint ai-key-error' : 'ai-key-hint'
            "
            (input)="draft.set(keyField.value); error.set(null)"
          />
          <span class="fg-field__hint" id="ai-key-hint">
            @let console =
              i18n.parts(
                'Create a key in the {*}. What the assistant uses is billed by {provider} to that account.',
                { provider: provider.name }
              );
            {{ console[0]
            }}<a
              [href]="provider.consoleUrl"
              target="_blank"
              rel="noopener noreferrer"
              >{{ provider.consoleName }}
              <fg-icon [icon]="icons.external" [size]="14" /><span
                class="fg-visually-hidden"
              >
                {{ t('(opens in a new tab)') }}</span
              ></a
            >{{ console[1] }}
          </span>
          @if (error(); as message) {
            <span class="fg-field__error" id="ai-key-error" role="alert">{{
              t(message)
            }}</span>
          }
        </div>
        <div class="section__actions">
          <button
            type="submit"
            class="fg-btn fg-btn--primary"
            [disabled]="draft().trim() === ''"
          >
            {{ t('Save key') }}
          </button>
        </div>
      </form>

      <div class="facts">
        <fg-icon [icon]="icons.shield" />
        <ul>
          <li>
            {{
              t(
                "The key is stored in this browser only. It is never sent to Freagram's servers, and neither are your requests or the model's answers."
              )
            }}
          </li>
          <li>
            @let sends =
              i18n.parts(
                'When you use the assistant, this page sends your request and the Mermaid source of the diagram you are working on straight to {*}, with your key.'
              );
            {{ sends[0] }}<code>{{ hostOf(provider.baseUrl) }}</code
            >{{ sends[1] }}
          </li>
          <li>
            {{
              t(
                'Anyone who can use this browser profile can read the key. Remove it when you are done on a computer that is not yours.'
              )
            }}
          </li>
        </ul>
      </div>
    </section>

    <section class="fg-card section__card" aria-labelledby="ai-model-title">
      <h3 class="card__title" id="ai-model-title">{{ t('Model') }}</h3>
      <fieldset class="models">
        <legend class="fg-visually-hidden">
          {{ t('Model the assistant uses') }}
        </legend>
        @for (model of models(); track model.id) {
          <label class="model" [class.is-selected]="choice() === model.id">
            <input
              class="model__input"
              type="radio"
              name="ai-model"
              [value]="model.id"
              [checked]="choice() === model.id"
              (change)="choose(model.id)"
            />
            <span class="model__name">
              {{ model.label }}
              @if (model.id === settings.defaultModel()) {
                <span class="fg-badge">{{ t('Default') }}</span>
              }
            </span>
            <span class="model__hint">{{ t(model.hint) }}</span>
            <code class="model__id">{{ model.id }}</code>
          </label>
        }
        <label class="model" [class.is-selected]="choice() === 'other'">
          <input
            class="model__input"
            type="radio"
            name="ai-model"
            value="other"
            [checked]="choice() === 'other'"
            (change)="chooseOther()"
          />
          <span class="model__name">{{ t('Another model') }}</span>
          <span class="model__hint">{{
            t('Any model id your key can use.')
          }}</span>
        </label>
      </fieldset>

      @if (choice() === 'other') {
        <div class="fg-field other">
          <label class="fg-field__label" for="ai-model-id">{{
            t('Model id')
          }}</label>
          <input
            #modelField
            id="ai-model-id"
            class="fg-input"
            type="text"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            [placeholder]="settings.defaultModel()"
            [value]="otherId()"
            [attr.aria-invalid]="otherError() ? 'true' : null"
            [attr.aria-describedby]="otherError() ? 'ai-model-error' : null"
            (input)="otherId.set(modelField.value)"
            (change)="saveOther()"
            (keydown.enter)="saveOther()"
          />
          @if (otherError(); as message) {
            <span class="fg-field__error" id="ai-model-error" role="alert">{{
              t(message)
            }}</span>
          }
        </div>
      }

      @if (settings.hasKey()) {
        <div class="available">
          @if (available(); as ids) {
            <div class="fg-field">
              <label class="fg-field__label" for="ai-available">{{
                t('Models your key can use')
              }}</label>
              <select
                #availableField
                id="ai-available"
                class="fg-select"
                [value]="settings.model()"
                (change)="choose(availableField.value)"
              >
                @if (!ids.includes(settings.model())) {
                  <option [value]="settings.model()" selected>
                    {{ settings.model() }}
                  </option>
                }
                @for (id of ids; track id) {
                  <option [value]="id" [selected]="id === settings.model()">
                    {{ id }}
                  </option>
                }
              </select>
            </div>
          } @else {
            <button
              type="button"
              class="fg-btn"
              [disabled]="listing()"
              (click)="listModels()"
            >
              @if (listing()) {
                <span class="fg-spinner" aria-hidden="true"></span>
              }
              {{ t('Show the models your key can use') }}
            </button>
          }
          @if (listError(); as message) {
            <span class="fg-field__error" role="alert">{{ message }}</span>
          }
        </div>
      }
    </section>
  `,
  styles: `
    @use './section';
    @include section.section;

    .providers {
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    }

    .available {
      display: grid;
      justify-items: start;
      gap: var(--fg-space-2);
      max-width: 24rem;
      margin-top: var(--fg-space-4);

      .fg-field {
        width: 100%;
      }
    }

    .card__title {
      font-size: var(--fg-text-lg);
    }

    .saved {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--fg-space-3);
      padding: var(--fg-space-3) var(--fg-space-4);
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-md);
      background: var(--fg-surface-2);
    }

    .saved__key {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      color: var(--fg-text);

      fg-icon {
        flex: none;
        color: var(--fg-success);
      }
    }

    code {
      font-family: var(--fg-font-mono);
      font-size: 0.925em;
    }

    .check {
      // (Empty until there is something to say.)
      margin-top: calc(-1 * var(--fg-space-3));
      font-size: var(--fg-text-sm);
      color: var(--fg-text-muted);

      &:empty {
        display: none;
      }

      &[data-state='works'] {
        color: var(--fg-success);
      }

      &[data-state='failed'] {
        color: var(--fg-danger);
      }
    }

    .form {
      display: grid;
      gap: var(--fg-space-4);
    }

    .key {
      max-width: 32rem;
      font-family: var(--fg-font-mono);
    }

    .fg-field__hint a {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }

    .facts {
      display: flex;
      gap: var(--fg-space-3);
      padding-top: var(--fg-space-4);
      border-top: 1px solid var(--fg-border);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);

      fg-icon {
        flex: none;
        margin-top: 2px;
        color: var(--fg-primary);
      }

      ul {
        display: grid;
        gap: var(--fg-space-2);
        margin: 0;
        padding-left: 1.1em;
      }
    }

    .models {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
      gap: var(--fg-space-3);
      margin: 0;
      padding: 0;
      border: 0;
    }

    .model {
      position: relative;
      display: grid;
      align-content: start;
      gap: 2px;
      padding: var(--fg-space-3);
      border: 1px solid var(--fg-border-strong);
      border-radius: var(--fg-radius-md);
      background: var(--fg-surface);
      cursor: pointer;
      transition: border-color var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        border-color: var(--fg-text-muted);
      }

      &.is-selected {
        border-color: var(--fg-primary);
        background: var(--fg-primary-soft);
        box-shadow: inset 0 0 0 1px var(--fg-primary);
      }

      &:has(:focus-visible) {
        outline: 2px solid var(--fg-focus-ring);
        outline-offset: 2px;
      }
    }

    // The real radio button covers the card: invisible, but it is what gets
    // the click, the focus and the arrow keys.
    .model__input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .model__name {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      font-weight: 600;
    }

    .model__hint,
    .model__id {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .model__id {
      overflow-wrap: anywhere;
    }

    .other {
      max-width: 24rem;
    }

    @media (prefers-reduced-motion: reduce) {
      .model {
        transition: none;
      }
    }
  `,
})
export class AiSection {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly settings = inject(AiSettings);
  private readonly assistant = inject(DiagramAssistant);
  private readonly toasts = inject(ToastService);

  protected readonly icons = {
    saved: CircleCheck,
    external: ExternalLink,
    shield: ShieldCheck,
  };
  protected readonly providers = AI_PROVIDERS;
  protected readonly models = computed(() => this.settings.models());

  /** The models the key can use, once asked for. */
  protected readonly available = signal<string[] | null>(null);
  protected readonly listing = signal(false);
  protected readonly listError = signal<string | null>(null);

  /** What is being typed into the key field. Never shown, never kept. */
  protected readonly draft = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly check = signal<Check>({ state: 'idle' });
  /** Counts the checks asked for, to tell the latest from an earlier one. */
  private checks = 0;
  protected readonly checking = computed(
    () => this.check().state === 'running',
  );

  /** Set while "Another model" is chosen and its id is still being typed. */
  private readonly typingOther = signal(false);
  protected readonly otherId = signal(this.customModel());
  protected readonly otherError = signal<string | null>(null);
  /** Which of the cards is selected. */
  protected readonly choice = computed(() => {
    if (this.typingOther()) return 'other';
    const model = this.settings.model();
    return this.settings.models().some((known) => known.id === model)
      ? model
      : 'other';
  });

  protected save(event: Event): void {
    event.preventDefault();
    const key = this.draft();
    const problem = keyProblem(key);
    if (problem) {
      this.error.set(this.t(problem));
      return;
    }
    if (!this.settings.setKey(key)) {
      this.error.set(
        msg(
          'This browser did not keep the key. Check that it allows this site to store data.',
        ),
      );
      return;
    }
    this.draft.set('');
    this.error.set(null);
    this.toasts.success(msg('Key saved in this browser'));
    // A mistyped key is best found out about now.
    void this.checkKey();
  }

  protected remove(): void {
    this.settings.removeKey();
    this.forgetCheck();
    this.toasts.success(msg('Key removed from this browser'));
  }

  /** The model in use, when it is not one of those offered by name. */
  private customModel(): string {
    const model = this.settings.model();
    return this.settings.models().some((known) => known.id === model)
      ? ''
      : model;
  }

  protected hostOf(url: string): string {
    return new URL(url).host;
  }

  /** The host in pieces that each end after a dot, to break the line at. */
  protected hostParts(url: string): string[] {
    return this.hostOf(url).match(/[^.]+\.?/g) ?? [];
  }

  protected hasKeyFor(provider: AiProviderId): boolean {
    return this.settings.hasKeyFor(provider);
  }

  /** Another provider: its own key, model and list of models. */
  protected chooseProvider(provider: AiProviderId): void {
    this.settings.setProvider(provider);
    this.typingOther.set(false);
    this.otherId.set(this.customModel());
    this.otherError.set(null);
    this.draft.set('');
    this.error.set(null);
    this.available.set(null);
    this.listError.set(null);
    this.forgetCheck();
  }

  /** Asks the provider which models the key can use. Nothing is billed. */
  protected async listModels(): Promise<void> {
    const key = this.settings.key();
    if (!key) return;
    const provider = this.settings.provider();
    this.listing.set(true);
    this.listError.set(null);
    try {
      const ids = await this.assistant.models(key, provider);
      if (this.settings.provider() === provider) this.available.set(ids);
    } catch (error) {
      if (this.settings.provider() === provider) {
        this.listError.set(
          error instanceof AssistantError
            ? this.t(error.message, error.params)
            : this.t('The key could not be checked.'),
        );
      }
    } finally {
      this.listing.set(false);
    }
  }

  /** Asks the provider whether the key works. Nothing is written, nothing billed. */
  protected async checkKey(): Promise<void> {
    const key = this.settings.key();
    if (!key) return;
    const model = this.settings.model();
    const asked = ++this.checks;
    this.check.set({ state: 'running' });
    try {
      const name = await this.assistant.check(
        key,
        model,
        this.settings.provider(),
      );
      // (Answered for a key or a model that is no longer the one in use.)
      if (asked !== this.checks) return;
      this.check.set({
        state: 'works',
        message: this.t('The key works, and can use {model}.', { model: name }),
      });
    } catch (error) {
      if (asked !== this.checks) return;
      this.check.set({
        state: 'failed',
        message:
          error instanceof AssistantError
            ? this.t(error.message, error.params)
            : this.t('The key could not be checked.'),
      });
    }
  }

  protected choose(model: string): void {
    this.typingOther.set(false);
    this.otherError.set(null);
    this.settings.setModel(model);
    this.forgetCheck();
  }

  /**
   * What was found out about a key or a model says nothing about the next:
   * the result goes, and one still on its way is not shown when it comes.
   */
  private forgetCheck(): void {
    this.checks++;
    this.check.set({ state: 'idle' });
  }

  protected chooseOther(): void {
    this.typingOther.set(true);
    if (this.otherId().trim() !== '') this.saveOther();
  }

  protected saveOther(): void {
    const id = this.otherId().trim();
    if (id === '') return;
    if (!this.settings.setModel(id)) {
      this.otherError.set(
        this.t(
          'A model id is one word, like {example}: letters, digits, dots, slashes and dashes.',
          { example: this.settings.defaultModel() },
        ),
      );
      return;
    }
    this.otherError.set(null);
    this.forgetCheck();
    // (Typed in an id that is on offer by name: its card is the choice.)
    this.typingOther.set(
      !this.settings.models().some((model) => model.id === id),
    );
  }
}
