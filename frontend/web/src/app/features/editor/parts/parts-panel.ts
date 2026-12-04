import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ChevronDown,
  ChevronUp,
  FolderTree,
  Layers,
  Presentation,
} from 'lucide';
import { I18n } from '../../../core/i18n/i18n.service';
import { Icon } from '../../../core/ui/icon';
import type { PartsMode, PartsView } from './parts-view';

/**
 * The parts of a big flowchart, in a small panel at the top left of the
 * canvas: pick one to light it inside the whole diagram, or to see it drawn
 * on its own.
 */
@Component({
  selector: 'fg-parts-panel',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = this.view();
    @let current = view.selected();
    <section class="panel" [attr.aria-label]="t('Parts of the diagram')">
      <button
        type="button"
        class="head"
        [attr.aria-expanded]="open()"
        aria-controls="fg-parts-list"
        (click)="open.set(!open())"
      >
        <fg-icon [icon]="icons.parts" />
        <span class="head__title">{{ t('Parts') }}</span>
        <span class="head__count">{{ view.list().length }}</span>
        <fg-icon [icon]="open() ? icons.collapse : icons.expand" [size]="14" />
      </button>

      @if (open()) {
        <ul class="list" id="fg-parts-list">
          <li>
            <button
              type="button"
              class="item"
              [attr.aria-current]="current === null ? 'true' : null"
              (click)="choose(null)"
            >
              <span class="item__title">{{ t('Whole diagram') }}</span>
            </button>
          </li>
          @for (part of view.list(); track part.id) {
            <li>
              <button
                type="button"
                class="item"
                [style.--_depth]="part.depth + 1"
                [attr.aria-current]="current === part.id ? 'true' : null"
                [title]="part.title"
                (click)="choose(part.id)"
              >
                <span class="item__title">{{ part.title }}</span>
                <span
                  class="item__meta"
                  [attr.aria-label]="
                    t('{nodes} nodes, {lines} lines to other parts', {
                      nodes: part.nodes.length,
                      lines: part.outside,
                    })
                  "
                >
                  {{ part.nodes.length }}
                </span>
              </button>
            </li>
          }
        </ul>

        <div class="actions">
          <button
            type="button"
            class="action"
            [title]="t('Show the parts one by one, full screen')"
            (click)="view.present()"
          >
            <fg-icon [icon]="icons.present" [size]="14" />
            {{ t('Present') }}
          </button>
          @if (canSplit()) {
            <button
              type="button"
              class="action"
              [title]="t('Make a diagram of each part, in a new folder')"
              [disabled]="splitting()"
              (click)="split.emit()"
            >
              <fg-icon [icon]="icons.split" [size]="14" />
              {{ t('Split into a folder') }}
            </button>
          }
        </div>

        @if (current) {
          <div
            class="modes"
            role="radiogroup"
            [attr.aria-label]="t('Show the part')"
          >
            <button
              type="button"
              class="mode"
              role="radio"
              [attr.aria-checked]="view.mode() === 'whole'"
              (click)="setMode('whole')"
            >
              {{ t('In the diagram') }}
            </button>
            <button
              type="button"
              class="mode"
              role="radio"
              [attr.aria-checked]="view.mode() === 'solo'"
              (click)="setMode('solo')"
            >
              {{ t('On its own') }}
            </button>
          </div>
          @if (view.mode() === 'solo' && view.soloFailed()) {
            <p class="note" role="status">
              {{ t('This part cannot be drawn on its own.') }}
            </p>
          }
        }
      }
    </section>
  `,
  styles: `
    :host {
      position: absolute;
      // (Lower where the page has tools across the top: see the editor.)
      top: var(--_parts-top, var(--fg-space-3));
      left: var(--fg-space-3);
      z-index: 2;
      width: 15rem;
      max-width: calc(100% - 2 * var(--fg-space-3));
    }

    .panel {
      display: flex;
      flex-direction: column;
      max-height: min(28rem, 60vh);
      border: 1px solid var(--_panel-border, var(--fg-border));
      border-radius: var(--fg-radius-lg);
      background: var(--_panel, var(--fg-surface));
      color: var(--_ink, var(--fg-text));
      box-shadow: var(--fg-shadow-raised);
    }

    button {
      font: inherit;
      color: inherit;
      background: none;
      border: 0;
      cursor: pointer;
    }

    button:focus-visible {
      outline: 2px solid var(--fg-focus-ring);
      outline-offset: -2px;
    }

    .head {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      min-height: 2.25rem;
      padding: 0 var(--fg-space-3);
      font-weight: 500;
    }

    .head__title {
      flex: 1;
      text-align: start;
    }

    .head__count,
    .item__meta {
      color: var(--_ink-muted, var(--fg-text-muted));
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
    }

    .list {
      overflow-y: auto;
      margin: 0;
      padding: 2px;
      border-top: 1px solid var(--_panel-border, var(--fg-border));
      list-style: none;
    }

    .item {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      width: 100%;
      min-height: 2rem;
      padding: 0 var(--fg-space-3) 0
        calc(var(--fg-space-3) + (var(--_depth, 1) - 1) * var(--fg-space-3));
      text-align: start;
    }

    .item:hover {
      background: var(--_panel-hover, var(--fg-primary-soft));
    }

    .item[aria-current='true'] {
      background: var(--_panel-hover, var(--fg-primary-soft));
      box-shadow: inset 2px 0 0 var(--fg-primary);
      font-weight: 500;
    }

    .item__title {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
      padding: 2px;
      border-top: 1px solid var(--_panel-border, var(--fg-border));
    }

    // Sized by their labels, so a long one moves to a line of its own
    // instead of running past the panel's edge.
    .action {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      gap: var(--fg-space-2);
      min-height: 2rem;
      padding: 0 var(--fg-space-2);
      color: var(--fg-primary);
      font-size: 0.8125rem;
      font-weight: 500;
      white-space: nowrap;
    }

    .action:hover:not(:disabled) {
      background: var(--_panel-hover, var(--fg-primary-soft));
    }

    .action:disabled {
      color: var(--_ink-muted, var(--fg-text-muted));
      cursor: progress;
    }

    .modes {
      display: flex;
      gap: 2px;
      padding: 2px;
      border-top: 1px solid var(--_panel-border, var(--fg-border));
    }

    .mode {
      flex: 1 1 0;
      min-width: 0;
      min-height: 2rem;
      padding: var(--fg-space-1) var(--fg-space-2);
      font-size: 0.8125rem;
      line-height: 1.2;
    }

    .mode:hover {
      background: var(--_panel-hover, var(--fg-primary-soft));
    }

    .mode[aria-checked='true'] {
      background: var(--fg-primary);
      color: var(--fg-on-primary);
    }

    .note {
      margin: 0;
      padding: var(--fg-space-2) var(--fg-space-3);
      border-top: 1px solid var(--_panel-border, var(--fg-border));
      color: var(--_ink-muted, var(--fg-text-muted));
      font-size: 0.8125rem;
    }
  `,
})
export class PartsPanel {
  protected readonly t = inject(I18n).t;
  readonly view = input.required<PartsView>();
  /** Something was chosen here: the page may want to fit the view. */
  readonly changed = output<void>();
  /** Offered to whoever may make diagrams of the parts (the owner). */
  readonly canSplit = input(false);
  readonly splitting = input(false);
  readonly split = output<void>();

  protected readonly open = signal(
    typeof window === 'undefined' ||
      window.matchMedia?.('(min-width: 48rem)').matches !== false,
  );

  protected readonly icons = {
    parts: Layers,
    expand: ChevronDown,
    collapse: ChevronUp,
    present: Presentation,
    split: FolderTree,
  };

  protected choose(id: string | null): void {
    this.view().select(id);
    this.changed.emit();
  }

  protected setMode(mode: PartsMode): void {
    this.view().setMode(mode);
    this.changed.emit();
  }
}
