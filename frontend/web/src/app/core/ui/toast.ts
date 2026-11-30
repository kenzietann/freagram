import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  inject,
  signal,
} from '@angular/core';
import { CircleAlert, CircleCheck, Info, X } from 'lucide';
import { Icon } from './icon';

export type ToastKind = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const DISMISS_AFTER_MS: Record<ToastKind, number> = {
  info: 4000,
  success: 3500,
  error: 7000,
};

/** Short, non-blocking confirmations and errors. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly items = signal<Toast[]>([]);
  readonly toasts = this.items.asReadonly();

  info(message: string): void {
    this.show('info', message);
  }

  success(message: string): void {
    this.show('success', message);
  }

  error(message: string): void {
    this.show('error', message);
  }

  dismiss(id: number): void {
    this.items.update((items) => items.filter((toast) => toast.id !== id));
  }

  private show(kind: ToastKind, message: string): void {
    const id = this.nextId++;
    this.items.update((items) => [...items.slice(-3), { id, kind, message }]);
    setTimeout(() => this.dismiss(id), DISMISS_AFTER_MS[kind]);
  }
}

@Component({
  selector: 'fg-toast-host',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- One polite and one assertive region so errors interrupt, successes don't. -->
    <div class="toasts" role="status" aria-live="polite">
      @for (toast of service.toasts(); track toast.id) {
        @if (toast.kind !== 'error') {
          <div class="toast" [attr.data-kind]="toast.kind">
            <fg-icon [icon]="toast.kind === 'success' ? check : info" />
            <span class="toast__message">{{ toast.message }}</span>
            <button
              type="button"
              class="toast__close"
              aria-label="Dismiss notification"
              (click)="service.dismiss(toast.id)"
            >
              <fg-icon [icon]="close" [size]="14" />
            </button>
          </div>
        }
      }
    </div>
    <div class="toasts toasts--errors" role="alert" aria-live="assertive">
      @for (toast of service.toasts(); track toast.id) {
        @if (toast.kind === 'error') {
          <div class="toast" data-kind="error">
            <fg-icon [icon]="alert" />
            <span class="toast__message">{{ toast.message }}</span>
            <button
              type="button"
              class="toast__close"
              aria-label="Dismiss notification"
              (click)="service.dismiss(toast.id)"
            >
              <fg-icon [icon]="close" [size]="14" />
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      right: var(--fg-space-4);
      bottom: var(--fg-space-4);
      z-index: var(--fg-z-toast);
      display: grid;
      gap: var(--fg-space-2);
      width: min(24rem, calc(100vw - 2rem));
      pointer-events: none;
    }

    .toasts {
      display: grid;
      gap: var(--fg-space-2);
    }

    .toast {
      display: flex;
      align-items: flex-start;
      gap: var(--fg-space-3);
      padding: var(--fg-space-3) var(--fg-space-3) var(--fg-space-3)
        var(--fg-space-4);
      border: 1px solid var(--fg-border);
      border-left: 3px solid var(--fg-primary);
      border-radius: var(--fg-radius-md);
      background: var(--fg-overlay);
      box-shadow: var(--fg-shadow-overlay);
      color: var(--fg-text);
      pointer-events: auto;
      animation: toast-in var(--fg-duration) var(--fg-ease);

      > fg-icon {
        margin-top: 2px;
        color: var(--fg-primary);
      }

      &[data-kind='success'] {
        border-left-color: var(--fg-success);

        > fg-icon {
          color: var(--fg-success);
        }
      }

      &[data-kind='error'] {
        border-left-color: var(--fg-danger);

        > fg-icon {
          color: var(--fg-danger);
        }
      }
    }

    .toast__message {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .toast__close {
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      border-radius: var(--fg-radius-sm);
      color: var(--fg-text-muted);
      cursor: pointer;

      &:hover {
        background: var(--fg-surface-2);
        color: var(--fg-text);
      }
    }

    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
  `,
})
export class ToastHost {
  protected readonly service = inject(ToastService);
  protected readonly check = CircleCheck;
  protected readonly info = Info;
  protected readonly alert = CircleAlert;
  protected readonly close = X;
}
