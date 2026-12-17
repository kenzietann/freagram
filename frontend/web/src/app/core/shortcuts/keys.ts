import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { keyLabels } from './shortcuts';

/** A key combination, drawn as keycaps: ⌘ ⇧ N. */
@Component({
  selector: 'fg-keys',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (key of labels(); track $index) {
      <kbd class="key">{{ key }}</kbd>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 2px;
    }

    .key {
      display: inline-grid;
      place-items: center;
      min-width: 1.375rem;
      height: 1.375rem;
      padding: 0 0.3125rem;
      border: 1px solid var(--fg-border-strong, var(--fg-border));
      border-bottom-width: 2px;
      border-radius: var(--fg-radius-sm, 4px);
      background: var(--fg-surface);
      color: var(--fg-text-muted);
      font-family: var(--fg-font-mono);
      font-size: 0.6875rem;
      font-weight: 500;
      line-height: 1;
      white-space: nowrap;
    }

    :host(.is-small) .key {
      min-width: 1.125rem;
      height: 1.125rem;
      padding: 0 0.25rem;
      font-size: 0.6875rem;
    }
  `,
})
export class Keys {
  /** `Mod+Shift+KeyN`, or several such joined by a space. */
  readonly combo = input.required<string>();
  protected readonly labels = computed(() => keyLabels(this.combo()));
}
