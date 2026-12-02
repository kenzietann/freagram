import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { I18n } from '../i18n/i18n.service';
import { ShapeIcon } from '../ui/shape-icon';
import { Keys } from './keys';
import {
  FIXED_SHORTCUTS,
  SHORTCUT_GROUPS,
  Shortcuts,
  comboOf,
} from './shortcuts';

/**
 * Every keyboard shortcut, by where it works. With `editable`, each one can
 * be given other keys, or none, and put back as it was.
 */
@Component({
  selector: 'fg-shortcut-list',
  imports: [Keys, ShapeIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups(); track group.id) {
      <section class="group" [attr.aria-labelledby]="'shortcuts-' + group.id">
        <h3 class="group__title" [id]="'shortcuts-' + group.id">
          {{ t(group.label) }}
        </h3>
        <p class="group__hint">{{ t(group.hint) }}</p>
        <ul class="rows" role="list">
          @for (entry of group.entries; track entry.id) {
            @let clash = clashOf(entry.id, entry.current);
            <li class="row" [class.is-recording]="recording() === entry.id">
              <span class="row__label">
                @if (entry.variant) {
                  <fg-shape-icon [variant]="entry.variant" />
                }
                {{ t(entry.label) }}
              </span>
              <span class="row__keys">
                @if (recording() === entry.id) {
                  <span class="row__prompt" aria-live="polite">{{
                    t('Press the new keys… (Esc to cancel)')
                  }}</span>
                } @else if (entry.current) {
                  <fg-keys [combo]="entry.current" />
                } @else {
                  <span class="row__none">{{ t('No shortcut') }}</span>
                }
              </span>
              @if (editable()) {
                <span class="row__actions">
                  <button
                    type="button"
                    class="fg-btn fg-btn--ghost fg-btn--sm"
                    [attr.aria-label]="
                      t('Change the keys for “{action}”', {
                        action: t(entry.label),
                      })
                    "
                    (click)="record(entry.id)"
                    (keydown)="onRecordKey($event, entry.id)"
                    (blur)="stopRecording(entry.id)"
                  >
                    {{ t(recording() === entry.id ? 'Listening…' : 'Change') }}
                  </button>
                  @if (entry.current) {
                    <button
                      type="button"
                      class="fg-btn fg-btn--ghost fg-btn--sm"
                      [attr.aria-label]="
                        t('Remove the keys for “{action}”', {
                          action: t(entry.label),
                        })
                      "
                      (click)="shortcuts.set(entry.id, '')"
                    >
                      {{ t('Remove') }}
                    </button>
                  }
                  @if (entry.changed) {
                    <button
                      type="button"
                      class="fg-btn fg-btn--ghost fg-btn--sm"
                      [attr.aria-label]="
                        t('Put back the keys for “{action}”', {
                          action: t(entry.label),
                        })
                      "
                      (click)="shortcuts.reset(entry.id)"
                    >
                      {{ t('Reset') }}
                    </button>
                  }
                </span>
              }
              @if (clash) {
                <p class="row__clash" role="status">
                  {{
                    t('Same keys as “{action}”: only one of them will work.', {
                      action: t(clash),
                    })
                  }}
                </p>
              }
            </li>
          }
        </ul>
      </section>
    }

    <section class="group" aria-labelledby="shortcuts-fixed">
      <h3 class="group__title" id="shortcuts-fixed">{{ t('Always') }}</h3>
      <p class="group__hint">{{ t('These keys cannot be changed.') }}</p>
      <ul class="rows" role="list">
        @for (entry of fixed; track entry.label) {
          <li class="row">
            <span class="row__label">{{ t(entry.label) }}</span>
            <span class="row__keys">
              @for (keys of entry.keys; track keys; let last = $last) {
                <fg-keys [combo]="keys" />
                @if (!last) {
                  <span class="row__or">{{ t('or') }}</span>
                }
              }
            </span>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--fg-space-6);
    }

    .group__title {
      font-size: var(--fg-text-md);
      font-weight: 700;
    }

    .group__hint {
      margin-top: var(--fg-space-1);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .rows {
      margin-top: var(--fg-space-3);
      border-top: 1px solid var(--fg-border);
    }

    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto;
      align-items: center;
      gap: var(--fg-space-1) var(--fg-space-3);
      min-height: 2.5rem;
      padding: var(--fg-space-1) 0;
      border-bottom: 1px solid var(--fg-border);

      &.is-recording {
        background: var(--fg-surface-2);
      }
    }

    .row__label {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      min-width: 0;
      color: var(--fg-text);
      font-size: var(--fg-text-sm);
    }

    .row__keys {
      display: flex;
      align-items: center;
      gap: var(--fg-space-1);
      justify-self: end;
    }

    .row__none,
    .row__or {
      color: var(--fg-text-subtle);
      font-size: var(--fg-text-xs);
    }

    .row__prompt {
      color: var(--fg-primary);
      font-size: var(--fg-text-xs);
      font-weight: 600;
    }

    .row__actions {
      display: flex;
      gap: 2px;
      min-width: 0;
    }

    .row__clash {
      grid-column: 1 / -1;
      margin: 0;
      color: var(--fg-warning, var(--fg-danger));
      font-size: var(--fg-text-xs);
    }

    @media (max-width: 640px) {
      .row {
        grid-template-columns: minmax(0, 1fr) auto;
      }

      .row__actions {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class ShortcutList {
  protected readonly t = inject(I18n).t;
  protected readonly shortcuts = inject(Shortcuts);

  readonly editable = input(false);

  protected readonly fixed = FIXED_SHORTCUTS;
  protected readonly recording = signal<string | null>(null);

  protected readonly groups = computed(() => {
    const all = this.shortcuts.all();
    return SHORTCUT_GROUPS.map((group) => ({
      ...group,
      entries: all.filter((entry) => entry.group === group.id),
    }));
  });

  protected clashOf(id: string, combo: string): string | null {
    return this.shortcuts.clashes(id, combo)[0]?.label ?? null;
  }

  protected record(id: string): void {
    this.recording.update((current) => (current === id ? null : id));
  }

  protected stopRecording(id: string): void {
    if (this.recording() === id) this.recording.set(null);
  }

  protected onRecordKey(event: KeyboardEvent, id: string): void {
    if (this.recording() !== id) return;
    // Tab leaves, as from any button.
    if (event.key === 'Tab') {
      this.recording.set(null);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      this.recording.set(null);
      return;
    }
    const combo = comboOf(event);
    if (!combo) return; // A modifier on its own: wait for the key.
    this.shortcuts.set(id, combo);
    this.recording.set(null);
  }
}
