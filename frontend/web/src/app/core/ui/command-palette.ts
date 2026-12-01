import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injectable,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Search } from 'lucide';
import { Icon } from './icon';
import { I18n } from '../i18n/i18n.service';

/** Something that can be done from anywhere, by name. */
export interface Command {
  id: string;
  /** What it does, as an instruction: "Zoom in", "Export as PNG". */
  label: string;
  /** Where it belongs: "Diagram", "View", "Go to"… */
  group: string;
  /** Its keyboard shortcut, if it has one, as it is shown. */
  keys?: string;
  /** For a page of the app: its number in the set, "01", "02"… */
  sheet?: string;
  run: () => void;
}

/** True on Apple keyboards, where the modifier is ⌘ rather than Ctrl. */
export function usesCommandKey(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
  );
}

/** A shortcut as it reads on this keyboard: `⌘ S` or `Ctrl S`. */
export function shortcut(key: string, shift = false): string {
  const parts = [usesCommandKey() ? '⌘' : 'Ctrl'];
  if (shift) parts.push(usesCommandKey() ? '⇧' : 'Shift');
  return [...parts, key].join(' ');
}

/**
 * Everything the command palette can offer right now. Each part of the app
 * that is on screen adds what it can do (and takes it away when it goes).
 */
@Injectable({ providedIn: 'root' })
export class CommandRegistry {
  protected readonly t = inject(I18n).t;
  private readonly sources = signal<ReadonlyArray<() => Command[]>>([]);

  /**
   * What is on offer at this very moment, in the order it was added (what
   * is always there first). Asked afresh every time: a source may depend
   * on anything, not only on what announces its changes.
   */
  commands(): Command[] {
    return this.sources().flatMap((source) => source());
  }

  /**
   * Adds commands for as long as their owner lives. `source` is read
   * whenever the palette opens, so it can leave out what does not apply at
   * that moment. Returns the function that takes them away again.
   */
  provide(source: () => Command[]): () => void {
    this.sources.update((sources) => [...sources, source]);
    return () =>
      this.sources.update((sources) =>
        sources.filter((other) => other !== source),
      );
  }
}

/**
 * Every word of the query must be in the command's name or group, or be the
 * number of its sheet.
 */
export function matches(command: Command, query: string): boolean {
  const text =
    `${command.group} ${command.label} ${command.sheet ?? ''}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word));
}

/**
 * The command palette: type a few letters of what you want to do, press
 * Enter. Everything in it can also be done some other way; this is the
 * way that needs neither a mouse nor knowing where the button is.
 */
@Component({
  selector: 'fg-command-palette',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="palette">
      <div class="search">
        <fg-icon [icon]="icons.search" />
        <label
          class="fg-visually-hidden"
          id="palette-title"
          for="palette-input"
          >{{ t('Command palette') }}</label
        >
        <!-- A combobox whose list is always open: the arrow keys move
             through the list while the caret stays in the field. -->
        <input
          #input
          id="palette-input"
          class="search__input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-autocomplete="list"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          [placeholder]="t('Type a command…')"
          [attr.aria-activedescendant]="
            shown().length > 0 ? 'palette-option-' + index() : null
          "
          (input)="search(input.value)"
          (keydown)="onKey($event)"
        />
      </div>

      <ul
        #list
        id="palette-list"
        class="list"
        role="listbox"
        aria-labelledby="palette-title"
      >
        @for (command of shown(); track command.id; let i = $index) {
          <li
            class="option"
            role="option"
            [id]="'palette-option-' + i"
            [attr.aria-selected]="i === index()"
            tabindex="-1"
            (click)="run(command)"
            (keydown.enter)="run(command)"
            (pointermove)="index.set(i)"
          >
            <span class="option__group">{{ t(command.group) }}</span>
            <span class="option__label">{{ t(command.label) }}</span>
            @if (command.sheet) {
              <span class="option__sheet fg-lettering">{{
                t('Sheet {n}', { n: command.sheet })
              }}</span>
            }
            @if (command.keys) {
              <kbd class="option__keys">{{ command.keys }}</kbd>
            }
          </li>
        }
      </ul>
      @if (shown().length === 0) {
        <p class="empty" role="status">
          {{ t('No command matches “{query}”.', { query: query() }) }}
        </p>
      }
    </div>
  `,
  styles: `
    // A sheet of its own, laid on top: ruled in ink like every dialog.
    .palette {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      max-height: min(28rem, calc(100dvh - 6rem));
      border: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-overlay);
      box-shadow: var(--fg-shadow-sheet);
      overflow: hidden;
      transform-origin: top left;
      animation: fg-register var(--fg-duration-enter) var(--fg-ease);
    }

    .search {
      display: flex;
      align-items: center;
      gap: var(--fg-space-3);
      padding: var(--fg-space-3) var(--fg-space-4);
      border-bottom: var(--fg-rule-width) solid var(--fg-rule);
      color: var(--fg-primary);
    }

    .search__input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: none;
      color: var(--fg-text);
      font: inherit;
      font-size: var(--fg-text-lg);

      &::placeholder {
        color: var(--fg-text-subtle);
      }

      // (The palette is the focus: its frame shows it.)
      &:focus {
        outline: none;
      }
    }

    .list {
      margin: 0;
      padding: var(--fg-space-1);
      list-style: none;
      overflow-y: auto;
    }

    .option {
      display: flex;
      align-items: center;
      gap: var(--fg-space-3);
      min-height: var(--fg-control-height);
      padding: var(--fg-space-1) var(--fg-space-3);
      color: var(--fg-text);
      cursor: pointer;

      // What Enter would run is printed in negative.
      &[aria-selected='true'] {
        background: var(--fg-primary);
        color: var(--fg-on-primary);

        .option__group,
        .option__sheet {
          color: inherit;
        }

        .option__keys {
          border-color: currentColor;
          background: none;
          color: inherit;
        }
      }
    }

    .option__group {
      flex: none;
      width: 5.5rem;
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .option__label {
      flex: 1;
      min-width: 0;
    }

    .option__sheet {
      flex: none;
      color: var(--fg-primary);
    }

    .option__keys {
      flex: none;
      padding: 0 var(--fg-space-2);
      border: 1px solid var(--fg-border-strong);
      background: var(--fg-surface);
      color: var(--fg-text-muted);
      font-family: inherit;
      font-size: var(--fg-text-xs);
      white-space: nowrap;
    }

    .empty {
      margin: 0;
      padding: var(--fg-space-4);
      color: var(--fg-text-muted);
    }
  `,
})
export class CommandPaletteDialog {
  protected readonly t = inject(I18n).t;
  private readonly registry = inject(CommandRegistry);
  private readonly ref = inject<DialogRef<Command | undefined>>(DialogRef);

  protected readonly icons = { search: Search };
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('input');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  /** What there is to choose from: as it was when the palette opened. */
  private readonly all = this.registry.commands();
  protected readonly query = signal('');
  protected readonly shown = computed(() =>
    this.all.filter((command) => matches(command, this.query())),
  );
  /** Which of the shown commands Enter would run. */
  protected readonly index = signal(0);

  constructor() {
    afterNextRender(() => this.input()?.nativeElement.focus());
  }

  protected search(query: string): void {
    this.query.set(query);
    this.index.set(0);
  }

  protected onKey(event: KeyboardEvent): void {
    const last = this.shown().length - 1;
    const move = (to: number) => {
      event.preventDefault();
      if (last < 0) return;
      this.index.set(to < 0 ? last : to > last ? 0 : to);
      this.reveal();
    };
    switch (event.key) {
      case 'ArrowDown':
        move(this.index() + 1);
        break;
      case 'ArrowUp':
        move(this.index() - 1);
        break;
      case 'Home':
        move(0);
        break;
      case 'End':
        move(last);
        break;
      case 'Enter': {
        event.preventDefault();
        const command = this.shown()[this.index()];
        if (command) this.run(command);
        break;
      }
    }
  }

  protected run(command: Command): void {
    // Closed first, run after: the command may want the focus for itself.
    this.ref.close(command);
  }

  /** Keeps the highlighted command in view while moving with the arrows. */
  private reveal(): void {
    this.list()
      ?.nativeElement.querySelector<HTMLElement>(
        `#palette-option-${this.index()}`,
      )
      ?.scrollIntoView?.({ block: 'nearest' });
  }
}

@Injectable({ providedIn: 'root' })
export class CommandPalette {
  private readonly dialog = inject(Dialog);
  private current: DialogRef<Command | undefined> | null = null;

  get isOpen(): boolean {
    return this.current !== null;
  }

  open(): void {
    if (this.current) return;
    const ref = this.dialog.open<Command | undefined>(CommandPaletteDialog, {
      backdropClass: 'fg-dialog-backdrop',
      panelClass: ['fg-dialog-panel', 'fg-dialog-panel--palette'],
      ariaLabelledBy: 'palette-title',
      // The field takes the focus itself.
      autoFocus: false,
      restoreFocus: true,
    });
    this.current = ref;
    ref.closed.subscribe((command) => {
      this.current = null;
      // After the palette is gone and the focus is back where it was.
      if (command) queueMicrotask(() => command.run());
    });
  }

  /** Ctrl/⌘ + K, from anywhere. True if the key was this shortcut. */
  handleKey(event: KeyboardEvent): boolean {
    if (
      !(event.metaKey || event.ctrlKey) ||
      event.altKey ||
      event.shiftKey ||
      event.key.toLowerCase() !== 'k'
    ) {
      return false;
    }
    event.preventDefault();
    if (this.current) this.current.close();
    else this.open();
    return true;
  }
}
