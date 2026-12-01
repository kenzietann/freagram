import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  inject,
  signal,
} from '@angular/core';
import { CircleAlert, CircleCheck, Info, X } from 'lucide';
import { Icon } from './icon';
import { I18n } from '../i18n/i18n.service';

export type ToastKind = 'info' | 'success' | 'error';

/** One thing that can be done about what the toast says, usually "Undo". */
export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  action?: ToastAction;
}

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

const DISMISS_AFTER_MS: Record<ToastKind, number> = {
  info: 4000,
  success: 3500,
  error: 7000,
};
/** A toast that offers something to do stays long enough to do it. */
const DISMISS_WITH_ACTION_MS = 8000;
/** After the pointer or the focus has left, nothing vanishes at once. */
const RESUME_AT_LEAST_MS = 2000;

interface Countdown {
  handle: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
}

/** Short, non-blocking confirmations and errors. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  protected readonly t = inject(I18n).t;
  private nextId = 1;
  private readonly items = signal<Toast[]>([]);
  private readonly countdowns = new Map<number, Countdown>();
  private paused = false;
  readonly toasts = this.items.asReadonly();

  info(message: string, options?: ToastOptions): void {
    this.show('info', message, options);
  }

  success(message: string, options?: ToastOptions): void {
    this.show('success', message, options);
  }

  error(message: string, options?: ToastOptions): void {
    this.show('error', message, options);
  }

  dismiss(id: number): void {
    const countdown = this.countdowns.get(id);
    if (countdown?.handle) clearTimeout(countdown.handle);
    this.countdowns.delete(id);
    this.items.update((items) => items.filter((toast) => toast.id !== id));
  }

  /** Does what the toast offers, and takes the toast away. */
  act(toast: Toast): void {
    this.dismiss(toast.id);
    toast.action?.run();
  }

  /**
   * Stops every countdown: somebody is reading a toast, or is on their way
   * to one of its buttons. Nothing disappears from under the pointer.
   */
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    const now = Date.now();
    for (const countdown of this.countdowns.values()) {
      if (!countdown.handle) continue;
      clearTimeout(countdown.handle);
      countdown.handle = null;
      countdown.remaining = Math.max(
        0,
        countdown.remaining - (now - countdown.startedAt),
      );
    }
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    for (const [id, countdown] of this.countdowns) {
      countdown.remaining = Math.max(countdown.remaining, RESUME_AT_LEAST_MS);
      this.start(id, countdown);
    }
  }

  private show(kind: ToastKind, message: string, options?: ToastOptions): void {
    const id = this.nextId++;
    const kept = this.items().slice(-3);
    for (const toast of this.items()) {
      if (!kept.includes(toast)) this.dismiss(toast.id);
    }
    this.items.update((items) => [
      ...items.slice(-3),
      { id, kind, message, action: options?.action },
    ]);
    const countdown: Countdown = {
      handle: null,
      remaining: options?.action
        ? DISMISS_WITH_ACTION_MS
        : DISMISS_AFTER_MS[kind],
      startedAt: Date.now(),
    };
    this.countdowns.set(id, countdown);
    if (!this.paused) this.start(id, countdown);
  }

  private start(id: number, countdown: Countdown): void {
    countdown.startedAt = Date.now();
    countdown.handle = setTimeout(() => this.dismiss(id), countdown.remaining);
  }
}

@Component({
  selector: 'fg-toast-host',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(pointerenter)': 'service.pause()',
    '(pointerleave)': 'service.resume()',
    '(focusin)': 'service.pause()',
    '(focusout)': 'service.resume()',
  },
  template: `
    <!-- One polite and one assertive region so errors interrupt, successes don't. -->
    <div class="toasts" role="status" aria-live="polite">
      @for (toast of service.toasts(); track toast.id) {
        @if (toast.kind !== 'error') {
          <div
            class="toast"
            [attr.data-kind]="toast.kind"
            animate.enter="toast-in"
            animate.leave="toast-out"
          >
            <fg-icon [icon]="toast.kind === 'success' ? check : info" />
            <span class="toast__message">{{ t(toast.message) }}</span>
            @if (toast.action; as action) {
              <button
                type="button"
                class="toast__action"
                (click)="service.act(toast)"
              >
                {{ t(action.label) }}
              </button>
            }
            <button
              type="button"
              class="toast__close"
              [attr.aria-label]="t('Dismiss notification')"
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
          <div
            class="toast"
            data-kind="error"
            animate.enter="toast-in"
            animate.leave="toast-out"
          >
            <fg-icon [icon]="alert" />
            <span class="toast__message">{{ t(toast.message) }}</span>
            @if (toast.action; as action) {
              <button
                type="button"
                class="toast__action"
                (click)="service.act(toast)"
              >
                {{ t(action.label) }}
              </button>
            }
            <button
              type="button"
              class="toast__close"
              [attr.aria-label]="t('Dismiss notification')"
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
      // A slip laid on the table: ruled all round, in red when it is bad news.
      border: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-overlay);
      box-shadow: var(--fg-shadow-overlay);
      color: var(--fg-text);
      pointer-events: auto;

      > fg-icon {
        margin-top: 2px;
        color: var(--fg-primary);
      }

      &[data-kind='error'] {
        border-color: var(--fg-danger);

        > fg-icon {
          color: var(--fg-danger);
        }
      }
    }

    .toast-in {
      animation: toast-in var(--fg-duration-enter) var(--fg-ease);
    }

    .toast-out {
      animation: toast-out var(--fg-duration-fast) var(--fg-ease) forwards;
    }

    .toast__message {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .toast__action {
      flex: none;
      padding: 0 var(--fg-space-2);
      border: 1px solid var(--fg-rule);
      color: var(--fg-primary);
      font-weight: 700;
      line-height: 1.5rem;
      cursor: pointer;
      transition:
        background-color var(--fg-duration-fast) var(--fg-ease),
        color var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        background: var(--fg-primary);
        color: var(--fg-on-primary);
      }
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
        transform: translateY(12px) rotate(-0.6deg);
      }
    }

    @keyframes toast-out {
      to {
        opacity: 0;
        transform: translateY(4px);
      }
    }
  `,
})
export class ToastHost {
  protected readonly t = inject(I18n).t;
  protected readonly service = inject(ToastService);
  protected readonly check = CircleCheck;
  protected readonly info = Info;
  protected readonly alert = CircleAlert;
  protected readonly close = X;
}
