import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { DiagramVersionSummaryDto } from '@freagram/shared';
import { Bot, X } from 'lucide';
import { Icon } from '../../core/ui/icon';
import { TimeAgoPipe } from '../../core/ui/time-ago.pipe';
import { HistoryStore } from './history.store';
import { I18n } from '../../core/i18n/i18n.service';
import { LocalDatePipe } from '../../core/i18n/local-date.pipe';

const REASON_LABELS: Record<DiagramVersionSummaryDto['reason'], string> = {
  create: 'Created',
  edit: 'Edited',
  restore: 'Restored',
};

/** Side panel listing the diagram's versions, newest first. */
@Component({
  selector: 'fg-history-panel',
  imports: [Icon, LocalDatePipe, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="header">
      <h2 class="title" id="history-title">{{ t('Version history') }}</h2>
      <button
        type="button"
        class="fg-btn fg-btn--ghost fg-btn--icon"
        [attr.aria-label]="t('Close version history')"
        (click)="history.close()"
      >
        <fg-icon [icon]="icons.close" />
      </button>
    </header>

    @switch (history.status()) {
      @case ('loading') {
        <div class="state" role="status">
          <span class="fg-spinner" aria-hidden="true"></span>
          <span class="fg-visually-hidden">{{ t('Loading versions') }}</span>
        </div>
      }
      @case ('error') {
        <div class="state" role="alert">
          <p>{{ t('Could not load the history.') }}</p>
          <button type="button" class="fg-btn" (click)="history.reload()">
            {{ t('Try again') }}
          </button>
        </div>
      }
      @default {
        <ol class="list" role="list" aria-labelledby="history-title">
          @for (entry of history.items(); track entry.id) {
            <li>
              <button
                type="button"
                class="entry"
                [class.is-selected]="
                  history.previewedId() === entry.id ||
                  (entry.isCurrent && history.previewedId() === null)
                "
                [attr.aria-current]="
                  history.previewedId() === entry.id ||
                  (entry.isCurrent && history.previewedId() === null)
                    ? 'true'
                    : null
                "
                [disabled]="history.opening() !== null"
                (click)="history.preview(entry)"
              >
                <span class="entry__when">
                  {{ entry.createdAt | localDate: 'datetime' }}
                  @if (entry.isCurrent) {
                    <span class="fg-badge fg-badge--primary">{{
                      t('Current')
                    }}</span>
                  }
                </span>
                <span class="entry__who">
                  @if (entry.via !== 'web') {
                    <fg-icon [icon]="icons.agent" [size]="12" />
                  }
                  {{ entry.authorName }}
                </span>
                <span class="entry__meta">
                  {{ reasons[entry.reason] }} · {{ entry.createdAt | timeAgo }}
                </span>
              </button>
            </li>
          }
        </ol>
        @if (history.hasMore()) {
          <div class="more">
            <button
              type="button"
              class="fg-btn fg-btn--block"
              [disabled]="history.loadingMore()"
              (click)="history.loadMore()"
            >
              {{ t('Load older versions') }}
            </button>
          </div>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      height: 100%;
      // The revision table of the sheet.
      border-left: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-surface);
      animation: fg-sheet-in var(--fg-duration-enter) var(--fg-ease) both;
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex: none;
      min-height: 2.25rem;
      padding: 0 var(--fg-space-1) 0 var(--fg-space-3);
      border-bottom: 1px solid var(--fg-border-strong);
    }

    .title {
      color: var(--fg-primary);
      font-family: var(--fg-font-mono);
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .list {
      flex: 1;
      min-height: 0;
      margin: 0;
      padding: var(--fg-space-2);
      overflow-y: auto;
    }

    .entry {
      display: grid;
      gap: 2px;
      width: 100%;
      padding: var(--fg-space-2) var(--fg-space-3);
      border: 1px solid transparent;
      color: var(--fg-text);
      text-align: left;
      cursor: pointer;
      transition: background-color var(--fg-duration-fast) var(--fg-ease);

      &:hover:not(:disabled) {
        background: var(--fg-primary-soft);
      }

      // The version on the canvas: ruled in ink, and marked.
      &.is-selected {
        border-color: var(--fg-rule);
        background: var(--fg-highlight-soft);
      }

      &:disabled {
        cursor: progress;
      }
    }

    .entry__when {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--fg-space-2);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .entry__who {
      display: flex;
      align-items: center;
      gap: var(--fg-space-1);
      font-size: var(--fg-text-sm);
      overflow-wrap: anywhere;
    }

    .entry__meta {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-xs);
    }

    .more {
      flex: none;
      padding: var(--fg-space-2);
      border-top: 1px solid var(--fg-border);
    }

    .state {
      display: grid;
      justify-items: center;
      align-content: center;
      flex: 1;
      gap: var(--fg-space-3);
      padding: var(--fg-space-6);
      color: var(--fg-text-muted);
      text-align: center;
    }
  `,
})
export class HistoryPanel {
  protected readonly t = inject(I18n).t;
  protected readonly history = inject(HistoryStore);
  protected readonly icons = { close: X, agent: Bot };
  protected readonly reasons = REASON_LABELS;
}
