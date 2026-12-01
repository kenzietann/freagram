import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  input,
  signal,
  viewChild,
  inject,
} from '@angular/core';
import {
  type DiffLine,
  diffLines,
  diffStats,
  foldUnchanged,
} from '@freagram/shared';
import { I18n } from '../../../core/i18n/i18n.service';

/** One row of the comparison as it is shown. */
type Row =
  | { kind: 'line'; id: string; line: DiffLine }
  | { kind: 'fold'; id: string; lines: DiffLine[] };

const idOf = (line: DiffLine) => `${line.before ?? ''}:${line.after ?? ''}`;

/**
 * Two versions of a source, compared line by line: what would go, what
 * would come, and a few lines around each change to tell where it is.
 *
 * Colour is not the only thing that tells the lines apart: each changed
 * line starts with a + or a −, and says "Added" or "Removed" to a screen
 * reader.
 */
@Component({
  selector: 'fg-code-diff',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Focusable, so that it can be scrolled with the keyboard. -->
    <div
      #region
      class="diff"
      role="region"
      tabindex="0"
      [attr.aria-label]="label()"
    >
      @if (rows().length === 0) {
        <p class="empty">{{ t('Both are empty.') }}</p>
      }
      <ol class="rows">
        @for (row of rows(); track row.id) {
          @if (row.kind === 'line') {
            <li class="row" [attr.data-type]="row.line.type">
              <span class="number" aria-hidden="true">{{
                row.line.before ?? ''
              }}</span>
              <span class="number" aria-hidden="true">{{
                row.line.after ?? ''
              }}</span>
              <span class="mark" aria-hidden="true">{{
                marks[row.line.type]
              }}</span>
              @if (row.line.type !== 'same') {
                <span class="fg-visually-hidden"
                  >{{ t(row.line.type === 'added' ? 'Added' : 'Removed') }}:
                </span>
              }
              <code class="text">{{ row.line.text || ' ' }}</code>
            </li>
          } @else {
            <li class="fold">
              <button
                type="button"
                class="fold__button"
                (click)="unfold(row.id)"
              >
                {{ t('Show {n} unchanged lines', { n: row.lines.length }) }}
              </button>
            </li>
          }
        }
      </ol>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .diff {
      max-height: 100%;
      overflow: auto;
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-md);
      background: var(--fg-surface);
      color: var(--fg-text);
      font-family: var(--fg-font-mono);
      font-size: var(--fg-text-sm);
      line-height: 1.55;

      &:focus-visible {
        outline: 2px solid var(--fg-focus-ring);
        outline-offset: 1px;
      }
    }

    .rows {
      // As wide as the longest line, so that a row's colour runs all the way.
      display: grid;
      min-width: max-content;
      margin: 0;
      padding: var(--fg-space-1) 0;
      list-style: none;
    }

    .row {
      display: grid;
      grid-template-columns: 2.75rem 2.75rem 1.25rem 1fr;
      align-items: baseline;
      padding-right: var(--fg-space-3);

      &[data-type='added'] {
        background: var(--fg-success-soft);
      }

      &[data-type='removed'] {
        background: var(--fg-danger-soft);
      }
    }

    .number {
      padding-right: var(--fg-space-2);
      color: var(--fg-text-subtle);
      font-variant-numeric: tabular-nums;
      text-align: right;
      user-select: none;
    }

    .mark {
      font-weight: 600;
      text-align: center;
      user-select: none;
    }

    .row[data-type='added'] .mark {
      color: var(--fg-success);
    }

    .row[data-type='removed'] .mark {
      color: var(--fg-danger);
    }

    .text {
      font: inherit;
      white-space: pre;
    }

    .fold {
      display: flex;
      padding: 2px var(--fg-space-3) 2px 5.5rem;
      border-block: 1px dashed var(--fg-border);
      background: var(--fg-surface-2);
    }

    .fold__button {
      padding: 0 var(--fg-space-2);
      border-radius: var(--fg-radius-sm);
      color: var(--fg-text-muted);
      font-family: var(--fg-font-sans, inherit);
      font-size: var(--fg-text-sm);
      cursor: pointer;

      &:hover {
        color: var(--fg-text);
        text-decoration: underline;
      }

      &:focus-visible {
        outline: 2px solid var(--fg-focus-ring);
        outline-offset: 1px;
      }
    }

    .empty {
      padding: var(--fg-space-3);
      color: var(--fg-text-muted);
      font-family: var(--fg-font-sans, inherit);
    }
  `,
})
export class CodeDiff {
  protected readonly t = inject(I18n).t;
  /** The source as it is, and as it would become. */
  readonly before = input.required<string>();
  readonly after = input.required<string>();

  protected readonly marks = { same: '', added: '+', removed: '−' } as const;
  private readonly region = viewChild<ElementRef<HTMLElement>>('region');

  private readonly lines = computed(() =>
    diffLines(this.before(), this.after()),
  );
  /** How many lines come and go. */
  readonly stats = computed(() => diffStats(this.lines()));
  /** Folds the person has opened. */
  private readonly unfolded = signal<ReadonlySet<string>>(new Set());

  protected readonly rows = computed<Row[]>(() => {
    const open = this.unfolded();
    const rows: Row[] = [];
    for (const row of foldUnchanged(this.lines())) {
      if (row.kind === 'line') {
        rows.push({ kind: 'line', id: idOf(row.line), line: row.line });
        continue;
      }
      const id = `fold:${idOf(row.lines[0])}`;
      if (open.has(id)) {
        for (const line of row.lines) {
          rows.push({ kind: 'line', id: idOf(line), line });
        }
      } else {
        rows.push({ kind: 'fold', id, lines: row.lines });
      }
    }
    return rows;
  });

  protected readonly label = computed(() => {
    const { added, removed } = this.stats();
    return this.t('Changes to the code: {added} added, {removed} removed', {
      added: this.t(added === 1 ? '{n} line' : '{n} lines', { n: added }),
      removed: this.t(removed === 1 ? '{n} line' : '{n} lines', { n: removed }),
    });
  });

  protected unfold(id: string): void {
    this.unfolded.update((open) => new Set(open).add(id));
    // The button that was pressed is replaced by the lines it stood for:
    // the focus goes to the comparison as a whole, not nowhere.
    this.region()?.nativeElement.focus({ preventScroll: true });
  }
}
