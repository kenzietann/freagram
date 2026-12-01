import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { Check, CircleAlert, CloudOff, Eye, Pencil } from 'lucide';
import { Icon } from '../../core/ui/icon';
import { EditorStore } from './editor.store';

/** "Saved", "Saving…", "Unsaved changes"… next to the diagram title. */
@Component({
  selector: 'fg-save-status',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = status();
    <span
      class="status"
      [attr.data-state]="view.state"
      role="status"
      aria-live="polite"
    >
      @if (view.state === 'saving' || view.state === 'connecting') {
        <span class="fg-spinner" aria-hidden="true"></span>
      } @else {
        <fg-icon [icon]="view.icon" [size]="14" />
      }
      <span>{{ view.label }}</span>
      @if (view.action; as action) {
        <button
          type="button"
          class="status__action"
          (click)="store.retrySave()"
        >
          {{ action }}
        </button>
      }
    </span>
  `,
  styles: `
    .status {
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-1);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      white-space: nowrap;

      .fg-spinner {
        width: 0.75rem;
        height: 0.75rem;
        border-width: 1.5px;
      }

      &[data-state='saved'] fg-icon {
        color: var(--fg-success);
      }

      &[data-state='offline'],
      &[data-state='conflict'],
      &[data-state='error'] {
        color: var(--fg-danger);
      }
    }

    .status__action {
      margin-left: var(--fg-space-1);
      color: var(--fg-primary);
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
  `,
})
export class SaveStatus {
  protected readonly store = inject(EditorStore);

  protected readonly status = computed(() => {
    const live = this.store.liveState();
    if (live === 'connecting') {
      return {
        state: 'connecting',
        label: 'Connecting…',
        icon: Check,
        action: null,
      };
    }
    // Live, but the connection is down: it comes back by itself.
    const reconnecting = live === 'on' && !this.store.liveConnected();
    if (!this.store.canEdit()) {
      return reconnecting
        ? {
            state: 'offline',
            label: 'Offline — reconnecting…',
            icon: CloudOff,
            action: null,
          }
        : { state: 'readonly', label: 'View only', icon: Eye, action: null };
    }
    if (live === 'on') {
      switch (this.store.saveState()) {
        case 'saved':
          return reconnecting
            ? {
                state: 'offline',
                label: 'Offline — reconnecting…',
                icon: CloudOff,
                action: null,
              }
            : { state: 'saved', label: 'Saved', icon: Check, action: null };
        case 'offline':
          return {
            state: 'offline',
            label: 'Offline — not saved yet',
            icon: CloudOff,
            action: null,
          };
        default:
          return {
            state: 'saving',
            label: 'Saving…',
            icon: Check,
            action: null,
          };
      }
    }
    switch (this.store.saveState()) {
      case 'saving':
        return { state: 'saving', label: 'Saving…', icon: Check, action: null };
      case 'unsaved':
        return {
          state: 'unsaved',
          label: 'Unsaved changes',
          icon: Pencil,
          action: null,
        };
      case 'offline':
        return {
          state: 'offline',
          label: 'Offline — not saved',
          icon: CloudOff,
          action: 'Retry',
        };
      case 'conflict':
        return {
          state: 'conflict',
          label: 'Changed elsewhere',
          icon: CircleAlert,
          action: null,
        };
      case 'error':
        return {
          state: 'error',
          label: 'Not saved',
          icon: CircleAlert,
          action: 'Retry',
        };
      default:
        return { state: 'saved', label: 'Saved', icon: Check, action: null };
    }
  });
}
