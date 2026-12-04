import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { ChevronLeft, ChevronRight, X } from 'lucide';
import { I18n } from '../../../core/i18n/i18n.service';
import { Icon } from '../../../core/ui/icon';
import type { DiagramCanvas } from '../diagram-canvas';
import type { PartsMode, PartsView } from './parts-view';

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', 'PageDown', ' ']);
const PREVIOUS_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp']);

/**
 * A big flowchart shown part by part, full screen: the whole diagram first,
 * then each part, lit inside it (and brought into view) or drawn on its own.
 * The bar along the bottom of the canvas steps through them; so do the arrow
 * keys, Space, Page Up/Down, Home and End. Escape ends it.
 */
@Component({
  selector: 'fg-parts-presenter',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = this.view();
    @let step = view.step();
    @let last = view.steps().length - 1;
    <nav class="bar" [attr.aria-label]="t('Presentation')">
      <button
        type="button"
        class="button"
        [disabled]="step === 0"
        [attr.aria-label]="t('Previous part')"
        [title]="t('Previous part') + ' (←)'"
        (click)="view.previous()"
      >
        <fg-icon [icon]="icons.previous" />
      </button>
      <p class="caption" aria-live="polite">
        <span class="caption__count">{{ step + 1 }} / {{ last + 1 }}</span>
        <span class="caption__title">{{ title() }}</span>
      </p>
      <button
        type="button"
        class="button"
        [disabled]="step === last"
        [attr.aria-label]="t('Next part')"
        [title]="t('Next part') + ' (→)'"
        (click)="view.next()"
      >
        <fg-icon [icon]="icons.next" />
      </button>
      <div
        class="modes"
        role="radiogroup"
        [attr.aria-label]="t('Show the part')"
      >
        <button
          type="button"
          class="mode"
          role="radio"
          [attr.aria-checked]="mode() === 'whole'"
          (click)="setMode('whole')"
        >
          {{ t('In the diagram') }}
        </button>
        <button
          type="button"
          class="mode"
          role="radio"
          [attr.aria-checked]="mode() === 'solo'"
          (click)="setMode('solo')"
        >
          {{ t('On its own') }}
        </button>
      </div>
      <button
        type="button"
        class="button"
        [attr.aria-label]="t('End the presentation')"
        [title]="t('End the presentation') + ' (Esc)'"
        (click)="end()"
      >
        <fg-icon [icon]="icons.end" />
      </button>
    </nav>
  `,
  styles: `
    :host {
      position: absolute;
      bottom: var(--fg-space-4);
      left: 50%;
      z-index: 3;
      max-width: calc(100% - 2 * var(--fg-space-3));
      transform: translateX(-50%);
    }

    .bar {
      display: flex;
      align-items: center;
      gap: var(--fg-space-1);
      padding: var(--fg-space-1);
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-lg);
      background: var(--fg-surface);
      color: var(--fg-text);
      box-shadow: var(--fg-shadow-raised);
    }

    button {
      font: inherit;
      color: inherit;
      background: none;
      border: 0;
      cursor: pointer;
    }

    button:disabled {
      color: var(--fg-text-subtle);
      cursor: default;
    }

    button:focus-visible {
      outline: 2px solid var(--fg-focus-ring);
      outline-offset: -2px;
    }

    .button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: var(--fg-radius);
    }

    .button:not(:disabled):hover,
    .mode:hover {
      background: var(--fg-primary-soft);
    }

    .caption {
      display: flex;
      align-items: baseline;
      gap: var(--fg-space-2);
      // One width for every title, so that the arrows stay under the
      // pointer while clicking through.
      width: 16rem;
      margin: 0;
      padding: 0 var(--fg-space-2);
    }

    .caption__count {
      flex: none;
      color: var(--fg-text-muted);
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
    }

    .caption__title {
      overflow: hidden;
      font-weight: 500;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .modes {
      display: flex;
      gap: 2px;
      margin: 0 var(--fg-space-1);
      padding-left: var(--fg-space-2);
      border-left: 1px solid var(--fg-border);
    }

    .mode {
      min-height: 2rem;
      padding: 0 var(--fg-space-2);
      border-radius: var(--fg-radius);
      font-size: 0.8125rem;
      white-space: nowrap;
    }

    .mode[aria-checked='true'] {
      background: var(--fg-primary);
      color: var(--fg-on-primary);
    }

    @media (max-width: 40rem) {
      .modes {
        display: none;
      }

      .caption {
        width: 11rem;
      }
    }
  `,
})
export class PartsPresenter {
  protected readonly t = inject(I18n).t;
  readonly view = input.required<PartsView>();
  readonly canvas = input.required<DiagramCanvas>();

  protected readonly icons = {
    previous: ChevronLeft,
    next: ChevronRight,
    end: X,
  };

  protected readonly title = computed(
    () => this.view().selectedPart()?.title ?? this.t('Whole diagram'),
  );
  /** How parts are shown (the whole diagram is always shown whole). */
  protected readonly mode = computed(() => this.view().preferredMode());

  constructor() {
    // Full screen for as long as it lasts; leaving full screen ends it.
    let filled = false;
    effect(() => {
      const canvas = this.canvas();
      const full = canvas.isFullscreen();
      if (full) filled = true;
      else if (filled) untracked(() => this.view().stopPresenting());
    });
    effect(() => {
      const canvas = this.canvas();
      untracked(() => {
        if (!canvas.isFullscreen()) void canvas.toggleFullscreen();
      });
    });

    // Each slide brought into view: a lit part as large as fits, anything
    // else whole. After the drawing has been marked (see PartsView).
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const view = this.view();
      const canvas = this.canvas();
      const part = view.selected();
      const mode = view.mode();
      const shown = view.shown();
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (mode === 'whole' && part && shown) {
          const frame = shown.svg.querySelectorAll('[data-fg-part="focus"]');
          if (frame.length) {
            canvas.fitTo([...frame]);
            return;
          }
        }
        canvas.fit();
      }, 30);
    });

    const onKey = (event: KeyboardEvent) => this.onKey(event);
    document.addEventListener('keydown', onKey, true);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
    });
  }

  protected setMode(mode: PartsMode): void {
    this.view().setMode(mode);
  }

  protected end(): void {
    this.view().stopPresenting();
    if (this.canvas().isFullscreen()) void this.canvas().toggleFullscreen();
  }

  private onKey(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    )
      return;
    const target = event.target;
    // A focused button keeps Space for itself.
    if (
      event.key === ' ' &&
      target instanceof Element &&
      target.closest('button')
    )
      return;
    const view = this.view();
    let handled = true;
    if (NEXT_KEYS.has(event.key)) view.next();
    else if (PREVIOUS_KEYS.has(event.key)) view.previous();
    else if (event.key === 'Home') view.goTo(0);
    else if (event.key === 'End') view.goTo(view.steps().length - 1);
    else if (event.key === 'Escape') this.end();
    else handled = false;
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
}
