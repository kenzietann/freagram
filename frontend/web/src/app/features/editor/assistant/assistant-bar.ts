import {
  CdkMenu,
  CdkMenuItem,
  CdkMenuItemRadio,
  CdkMenuTrigger,
} from '@angular/cdk/menu';
import { Dialog, type DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  Injector,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowUp, ChevronDown, Sparkles, Square, Wrench, X } from 'lucide';
import { AiSettings } from '../../../core/ai/ai-settings';
import { Icon } from '../../../core/ui/icon';
import { EditorStore } from '../editor.store';
import { AssistantStore } from './assistant.store';
import { ProposalDialog } from './proposal-dialog';
import { I18n, msg } from '../../../core/i18n/i18n.service';

/** What is said while an answer is on its way. */
const STEPS = {
  asking: msg('Asking {model}…'),
  writing: msg('{model} is writing…'),
  checking: msg('Checking that the diagram draws…'),
  fixing: msg('It did not draw. Asking {model} to fix it…'),
} as const;

/**
 * The assistant's prompt box, on the canvas: describe a diagram or a change,
 * and the chosen model writes the Mermaid for it — with the person's own
 * key, straight from this page (see `AssistantStore`).
 *
 * What comes back is never applied by itself: it opens as a proposal, a
 * diff to accept or reject (`ProposalDialog`).
 */
@Component({
  selector: 'fg-assistant-bar',
  imports: [
    Icon,
    RouterLink,
    CdkMenu,
    CdkMenuItem,
    CdkMenuItemRadio,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (assistant.available()) {
      @let phase = assistant.phase();
      <section class="assistant" [attr.aria-label]="t('Diagram assistant')">
        <!-- What the assistant has to say: how far it is, an answer in
             words, or what went wrong. Read out as it changes. -->
        <div class="status" role="status">
          @if (phase.name === 'working') {
            <p class="note">
              <span class="fg-spinner" aria-hidden="true"></span>
              <span>{{
                t(steps[phase.step], { model: settings.modelLabel() })
              }}</span>
              @if (phase.written > 0) {
                <!-- (Counting is for the eyes; read out, it would never stop.) -->
                <span class="note__count" aria-hidden="true">{{
                  t('{n} characters', { n: phase.written.toLocaleString() })
                }}</span>
              }
            </p>
          } @else if (phase.name === 'said') {
            <div class="note note--said">
              <p class="note__text">{{ t(phase.text) }}</p>
              <button
                type="button"
                class="note__close"
                [attr.aria-label]="t('Dismiss')"
                (click)="assistant.dismiss()"
              >
                <fg-icon [icon]="icons.close" [size]="16" />
              </button>
            </div>
          } @else if (phase.name === 'failed') {
            <div class="note note--failed">
              <p class="note__text">
                {{ t(phase.message) }}
                @if (inSettings(phase.kind)) {
                  <a class="note__link" routerLink="/settings/ai">{{
                    t('Open AI settings')
                  }}</a>
                }
              </p>
              <button
                type="button"
                class="note__close"
                [attr.aria-label]="t('Dismiss')"
                (click)="assistant.dismiss()"
              >
                <fg-icon [icon]="icons.close" [size]="16" />
              </button>
            </div>
          }
        </div>

        @if (editor.renderError() && !assistant.working()) {
          <button type="button" class="fix" (click)="fix()">
            <fg-icon [icon]="icons.fix" [size]="16" />
            {{ t('Fix the error with AI') }}
          </button>
        }

        <form class="box" (submit)="send($event)">
          <fg-icon class="box__icon" [icon]="icons.assistant" />
          <label class="fg-visually-hidden" for="assistant-prompt">{{
            t('Describe a diagram or a change')
          }}</label>
          <textarea
            #prompt
            id="assistant-prompt"
            class="box__prompt"
            rows="1"
            [placeholder]="t('Describe a diagram or a change…')"
            autocomplete="off"
            aria-describedby="assistant-hint"
            [readOnly]="assistant.working()"
            (input)="typed()"
            (keydown)="onKey($event)"
          ></textarea>
          <button
            type="button"
            class="box__model"
            [attr.aria-label]="
              t('Model: {model}', { model: settings.modelLabel() })
            "
            [title]="t('Model: {model}', { model: settings.modelLabel() })"
            [cdkMenuTriggerFor]="models"
          >
            <span class="box__model-name">{{ modelName() }}</span>
            <fg-icon [icon]="icons.chevron" [size]="12" />
          </button>
          <!-- One button for both, so that it keeps the focus when what it
               does changes: asking, then stopping, then asking again. -->
          <button
            type="button"
            class="box__send"
            [attr.aria-label]="
              assistant.working() ? 'Stop' : 'Ask the assistant'
            "
            [title]="t(assistant.working() ? 'Stop (Esc)' : 'Ask (Enter)')"
            [attr.aria-disabled]="
              !assistant.working() && empty() ? 'true' : null
            "
            (click)="assistant.working() ? stop() : send()"
          >
            <fg-icon
              [icon]="assistant.working() ? icons.stop : icons.send"
              [size]="assistant.working() ? 14 : 18"
            />
          </button>
        </form>

        <!-- Shown while the box is in use; always there for assistive
             technology, as the description of the field. -->
        <p class="hint" id="assistant-hint">
          @if (settings.hasKey()) {
            {{
              t(
                "Your request and this diagram's code go straight to {provider}, with your key. Enter sends; Shift + Enter starts a new line.",
                { provider: settings.providerInfo().name }
              )
            }}
          } @else {
            {{
              t('The assistant uses your own {provider} API key.', {
                provider: settings.providerInfo().name,
              })
            }}
            <a class="hint__link" routerLink="/settings/ai">{{
              t('Add it in Settings')
            }}</a>
          }
        </p>
      </section>
    }

    <ng-template #models>
      <div class="fg-menu" cdkMenu>
        <div class="fg-menu__label" id="assistant-models">{{ t('Model') }}</div>
        @for (model of offered(); track model.id) {
          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItemRadio
            [cdkMenuItemChecked]="settings.model() === model.id"
            (cdkMenuItemTriggered)="settings.setModel(model.id)"
          >
            {{ model.label }}
          </button>
        }
        <a class="fg-menu__item" cdkMenuItem routerLink="/settings/ai">{{
          t('AI settings…')
        }}</a>
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      position: absolute;
      bottom: var(--fg-space-3);
      left: var(--fg-space-3);
      z-index: 1;
      // (The view controls are in the other corner.)
      width: min(30rem, calc(100% - 17.5rem));
      pointer-events: none;
    }

    // On a narrow canvas: across it, above the view controls.
    @container canvas (max-width: 44rem) {
      :host {
        right: var(--fg-space-3);
        bottom: calc(var(--fg-control-height) + 2 * var(--fg-space-3));
        width: auto;
      }
    }

    .assistant {
      position: relative;
      display: grid;
      gap: var(--fg-space-2);
      justify-items: start;

      > * {
        pointer-events: auto;
      }
    }

    .status {
      max-width: 100%;

      // (Nothing to say: nothing there.)
      &:empty {
        display: none;
      }
    }

    .note,
    .fix,
    .box {
      border: 1px solid var(--_panel-border, var(--fg-border));
      background: var(--_panel, var(--fg-surface));
      color: var(--_ink, var(--fg-text));
      box-shadow: var(--fg-shadow-raised);
    }

    .note {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      max-width: 100%;
      margin: 0;
      padding: var(--fg-space-2) var(--fg-space-3);
      border-radius: var(--fg-radius-lg);
      font-size: var(--fg-text-sm);
      pointer-events: auto;

      &--said,
      &--failed {
        align-items: flex-start;
      }

      &--failed {
        border-color: var(--fg-danger);
      }
    }

    .note__text {
      margin: 0;
      max-height: 9rem;
      overflow: auto;
      overflow-wrap: anywhere;
      white-space: pre-line;
    }

    .note__count {
      color: var(--_ink-muted, var(--fg-text-muted));
      font-variant-numeric: tabular-nums;
    }

    .note__link,
    .hint__link {
      margin-left: var(--fg-space-1);
      color: var(--_accent, var(--fg-primary));
      font-weight: 600;
      text-decoration: underline;
    }

    .note__close {
      flex: none;
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: var(--fg-radius-sm);
      color: var(--_ink-muted, var(--fg-text-muted));
      cursor: pointer;

      &:hover {
        background: var(--_panel-hover, var(--fg-surface-2));
        color: var(--_ink, var(--fg-text));
      }
    }

    .fix {
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-2);
      min-height: calc(var(--fg-control-height) - 4px);
      padding: 0 var(--fg-space-3);
      border-radius: var(--fg-radius-full);
      font-size: var(--fg-text-sm);
      font-weight: 600;
      cursor: pointer;

      &:hover {
        background: var(--_panel-hover, var(--fg-surface-2));
      }
    }

    .box {
      display: flex;
      align-items: flex-end;
      gap: var(--fg-space-1);
      width: 100%;
      padding: 4px;
      border-radius: var(--fg-radius-lg);
      transition: border-color var(--fg-duration-fast) var(--fg-ease);

      &:focus-within {
        border-color: var(--_accent, var(--fg-primary));
      }
    }

    .box__icon {
      flex: none;
      align-self: flex-start;
      margin: 6px 2px 0 6px;
      color: var(--_accent, var(--fg-primary));
    }

    .box__prompt {
      flex: 1;
      min-width: 0;
      max-height: 8rem;
      padding: 5px var(--fg-space-1);
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      font-size: var(--fg-text-md);
      line-height: 1.4;
      resize: none;

      &::placeholder {
        color: var(--_ink-muted, var(--fg-text-muted));
      }

      // Where the box is narrow, what it asks for stays on one line instead
      // of breaking into a second one that is cut off.
      &:placeholder-shown {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      // (The box around it shows the focus.)
      &:focus {
        outline: none;
      }

      // Waiting for an answer: what was asked can be read, not changed.
      &:read-only {
        opacity: 0.6;
      }
    }

    .box__model {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 2px;
      max-width: 8.5rem;
      height: calc(var(--fg-control-height) - 4px);
      padding: 0 var(--fg-space-2);
      border-radius: var(--fg-radius-md);
      color: var(--_ink-muted, var(--fg-text-muted));
      font-size: var(--fg-text-sm);
      font-weight: 600;
      cursor: pointer;

      &:hover,
      &[aria-expanded='true'] {
        background: var(--_panel-hover, var(--fg-surface-2));
        color: var(--_ink, var(--fg-text));
      }
    }

    .box__model-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .box__send {
      flex: none;
      display: grid;
      place-items: center;
      width: calc(var(--fg-control-height) - 4px);
      height: calc(var(--fg-control-height) - 4px);
      border-radius: var(--fg-radius-md);
      background: var(--fg-primary);
      color: var(--fg-on-primary, #ffffff);
      cursor: pointer;

      &:hover:not([aria-disabled='true']) {
        background: var(--fg-primary-hover);
      }

      // Nothing to send yet. (Not "disabled": a button that is switched
      // off drops the keyboard focus it holds.)
      &[aria-disabled='true'] {
        opacity: 0.45;
        cursor: default;
      }
    }

    .fix,
    .note__close,
    .box__model,
    .box__send {
      &:focus-visible {
        outline: 2px solid var(--_accent, var(--fg-focus-ring));
        outline-offset: 1px;
      }
    }

    .hint {
      // Out of the way until the box is in use — and then above it, laid
      // over the canvas: it must not move what it belongs to. (A box that
      // shifts as it takes the focus is gone from under the pointer between
      // pressing and letting go, and the click is lost.)
      position: absolute;
      bottom: calc(100% + var(--fg-space-2));
      left: 0;
      display: none;
      max-width: 100%;
      margin: 0;
      padding: var(--fg-space-1) var(--fg-space-3);
      border-radius: var(--fg-radius-md);
      background: var(--_panel, var(--fg-surface));
      color: var(--_ink-muted, var(--fg-text-muted));
      font-size: var(--fg-text-xs);
    }

    .assistant:focus-within .hint {
      display: block;
    }

    @media (prefers-reduced-motion: reduce) {
      .box {
        transition: none;
      }
    }
  `,
})
export class AssistantBar {
  protected readonly t = inject(I18n).t;
  protected readonly assistant = inject(AssistantStore);
  protected readonly editor = inject(EditorStore);
  protected readonly settings = inject(AiSettings);
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(Injector);

  protected readonly icons = {
    assistant: Sparkles,
    send: ArrowUp,
    stop: Square,
    fix: Wrench,
    close: X,
    chevron: ChevronDown,
  };
  protected readonly steps = STEPS;

  private readonly prompt =
    viewChild<ElementRef<HTMLTextAreaElement>>('prompt');
  /** Whether anything is typed (the text itself stays in the field). */
  protected readonly empty = signal(true);

  /** The models on offer, and the chosen one if it is none of them. */
  protected readonly offered = computed(() => {
    const chosen = this.settings.model();
    const models = this.settings.models();
    return models.some((model) => model.id === chosen)
      ? models
      : [...models, { id: chosen, label: chosen, short: chosen, hint: '' }];
  });
  protected readonly modelName = computed(() => {
    const chosen = this.settings.model();
    return (
      this.settings.models().find((model) => model.id === chosen)?.short ??
      chosen
    );
  });

  private review: DialogRef<void, ProposalDialog> | null = null;

  constructor() {
    // A proposal opens for review; when it is settled, the review closes.
    effect(() => {
      const proposal = this.assistant.proposal();
      untracked(() => {
        if (proposal && !this.review) this.openReview();
        else if (!proposal) this.closeReview();
      });
    });
    // What was asked for has been done: the box is free for the next thing.
    effect(() => {
      if (this.assistant.accepted() > 0) untracked(() => this.clear());
    });
    inject(DestroyRef).onDestroy(() => this.closeReview());
  }

  /** Which problems are for the settings page to solve. */
  protected inSettings(kind: string): boolean {
    return kind === 'no-key' || kind === 'key' || kind === 'model';
  }

  protected typed(): void {
    const field = this.prompt()?.nativeElement;
    if (!field) return;
    this.empty.set(field.value.trim() === '');
    // As tall as what is in it (up to a limit set in the styles).
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }

  protected send(event?: Event): void {
    event?.preventDefault();
    const field = this.prompt()?.nativeElement;
    if (!field || field.value.trim() === '' || this.assistant.working()) return;
    void this.assistant.ask(field.value);
  }

  protected stop(): void {
    this.assistant.stop();
    this.prompt()?.nativeElement.focus();
  }

  /** Asks for the error to be fixed. (From the button that offers it.) */
  protected fix(): void {
    // The button goes while the answer is on its way: the focus moves to
    // the box, where it is safe, rather than vanish with the button.
    this.prompt()?.nativeElement.focus();
    void this.assistant.fix();
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      // Enter sends; Shift + Enter is a new line.
      event.preventDefault();
      this.send();
    } else if (event.key === 'Escape') {
      const phase = this.assistant.phase().name;
      if (phase === 'idle') return;
      // Escape stops what is under way, or puts away what was said.
      event.stopPropagation();
      if (phase === 'working') this.assistant.stop();
      else this.assistant.dismiss();
    }
  }

  private clear(): void {
    const field = this.prompt()?.nativeElement;
    if (!field) return;
    field.value = '';
    field.style.height = 'auto';
    this.empty.set(true);
  }

  private openReview(): void {
    const review = this.dialog.open<void, unknown, ProposalDialog>(
      ProposalDialog,
      {
        // The stores of this editor page, not of the application.
        injector: this.injector,
        backdropClass: 'fg-dialog-backdrop',
        panelClass: ['fg-dialog-panel', 'fg-dialog-panel--wide'],
        ariaLabelledBy: 'proposal-title',
        // The title and what the assistant says first; the buttons come
        // after what there is to look at.
        autoFocus: 'dialog',
        restoreFocus: true,
      },
    );
    this.review = review;
    review.closed.subscribe(() => {
      if (this.review === review) this.review = null;
      // Closed with Escape or a click beside it: that is a "no".
      this.assistant.reject();
    });
  }

  private closeReview(): void {
    const review = this.review;
    this.review = null;
    review?.close();
  }
}
