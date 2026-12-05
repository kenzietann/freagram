import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MAX_COMMENT_LENGTH, type CommentPersonDto } from '@freagram/shared';
import { I18n } from '../../../core/i18n/i18n.service';
import { Avatar } from '../../../core/ui/avatar';
import { CommentsStore } from './comments.store';

/** What was written: the words, and who of the people named in them to tell. */
export interface CommentDraft {
  body: string;
  mentions: string[];
}

/** `@` and the start of a name, right before the caret. */
const MENTION = /(^|\s)@([^\s@]{0,40})$/u;
const MAX_SUGGESTIONS = 6;

let nextId = 0;

/**
 * A box to write a comment in. Typing `@` offers the people who can open
 * the diagram; whoever is picked, and still named when the comment is sent,
 * gets an email about it.
 */
@Component({
  selector: 'fg-comment-composer',
  imports: [Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="composer">
      <textarea
        #field
        class="fg-input composer__field"
        [id]="fieldId"
        rows="2"
        [attr.aria-label]="label()"
        [placeholder]="placeholder()"
        [maxLength]="maxLength"
        [value]="text()"
        role="combobox"
        aria-autocomplete="list"
        [attr.aria-expanded]="suggestions().length > 0"
        [attr.aria-controls]="suggestions().length > 0 ? listId : null"
        [attr.aria-activedescendant]="
          suggestions().length > 0 ? listId + '-' + active() : null
        "
        (input)="onInput(field)"
        (click)="lookAt(field)"
        (keydown)="onKey($event, field)"
        (blur)="closeSoon()"
      ></textarea>
      @if (suggestions().length > 0) {
        <ul
          class="people"
          role="listbox"
          [id]="listId"
          [attr.aria-label]="t('People')"
        >
          @for (person of suggestions(); track person.userId; let i = $index) {
            <li
              role="option"
              class="person"
              [id]="listId + '-' + i"
              [class.is-active]="i === active()"
              [attr.aria-selected]="i === active()"
              (pointerdown)="$event.preventDefault(); choose(person, field)"
            >
              <fg-avatar
                [name]="person.name"
                [src]="person.avatarUrl"
                [size]="20"
              />
              <span class="person__name">{{ person.name }}</span>
            </li>
          }
        </ul>
      }
      <div class="composer__actions">
        <span class="composer__hint">{{
          t('@ to mention · Ctrl/⌘ + Enter to send')
        }}</span>
        @if (cancellable()) {
          <button
            type="button"
            class="fg-btn fg-btn--ghost fg-btn--sm"
            (click)="cancelled.emit()"
          >
            {{ t('Cancel') }}
          </button>
        }
        <button
          type="button"
          class="fg-btn fg-btn--primary fg-btn--sm"
          [disabled]="empty() || comments.busy()"
          (click)="send()"
        >
          {{ submitLabel() }}
        </button>
      </div>
    </div>
  `,
  styles: `
    .composer {
      position: relative;
      display: grid;
      gap: var(--fg-space-2);
    }

    .composer__field {
      width: 100%;
      min-height: 3.5rem;
      max-height: 12rem;
      resize: vertical;
      font: inherit;
      font-size: var(--fg-text-sm);
      line-height: 1.45;
    }

    .composer__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--fg-space-2);
    }

    .composer__hint {
      margin-right: auto;
      color: var(--fg-text-muted);
      font-size: var(--fg-text-xs);
    }

    .people {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: var(--fg-z-sticky);
      margin: var(--fg-space-1) 0 0;
      padding: var(--fg-space-1);
      list-style: none;
      border: 1px solid var(--fg-border-strong);
      background: var(--fg-surface);
      box-shadow: var(--fg-shadow-overlay);
    }

    .person {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      padding: var(--fg-space-1) var(--fg-space-2);
      font-size: var(--fg-text-sm);
      cursor: pointer;

      &.is-active,
      &:hover {
        background: var(--fg-primary-soft);
      }
    }

    .person__name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class CommentComposer {
  protected readonly t = inject(I18n).t;
  protected readonly comments = inject(CommentsStore);

  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly submitLabel = input.required<string>();
  /** What the box starts with (when a comment is being changed). */
  readonly initial = input('');
  readonly cancellable = input(false);
  /** Put the caret in the box as soon as it is shown. */
  readonly autofocus = input(false);

  readonly submitted = output<CommentDraft>();
  readonly cancelled = output<void>();

  protected readonly maxLength = MAX_COMMENT_LENGTH;
  protected readonly fieldId = `comment-field-${++nextId}`;
  protected readonly listId = `comment-people-${nextId}`;
  private readonly field =
    viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

  protected readonly text = signal('');
  protected readonly empty = computed(() => this.text().trim() === '');
  /** The name being typed after an `@`, or null. */
  private readonly query = signal<string | null>(null);
  protected readonly active = signal(0);
  /** Everyone picked from the list, by name. */
  private readonly picked = new Map<string, string>();

  protected readonly suggestions = computed<CommentPersonDto[]>(() => {
    const query = this.query();
    if (query === null) return [];
    const wanted = query.toLocaleLowerCase();
    return this.comments
      .people()
      .filter((person) => person.name.toLocaleLowerCase().includes(wanted))
      .slice(0, MAX_SUGGESTIONS);
  });

  constructor() {
    afterNextRender(() => {
      this.text.set(this.initial());
      const field = this.field().nativeElement;
      field.value = this.initial();
      if (this.autofocus()) {
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
      }
    });
  }

  protected onInput(field: HTMLTextAreaElement): void {
    this.text.set(field.value);
    this.lookAt(field);
  }

  /** Whether the caret is just after `@name`: then offer people. */
  protected lookAt(field: HTMLTextAreaElement): void {
    const before = field.value.slice(0, field.selectionStart ?? 0);
    const match = MENTION.exec(before);
    if (match) void this.comments.loadPeople();
    this.query.set(match ? match[2] : null);
    this.active.set(0);
  }

  protected onKey(event: KeyboardEvent, field: HTMLTextAreaElement): void {
    const options = this.suggestions();
    if (options.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        this.active.set(
          (this.active() + step + options.length) % options.length,
        );
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        this.choose(options[this.active()], field);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.query.set(null);
        return;
      }
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.send();
      return;
    }
    if (event.key === 'Escape' && this.cancellable()) {
      event.preventDefault();
      event.stopPropagation();
      this.cancelled.emit();
    }
  }

  /** Puts `@Name ` in place of what was typed after the `@`. */
  protected choose(person: CommentPersonDto, field: HTMLTextAreaElement): void {
    const caret = field.selectionStart ?? field.value.length;
    const before = field.value.slice(0, caret);
    const match = MENTION.exec(before);
    if (!match) return;
    const start = caret - match[2].length;
    const inserted = `${person.name} `;
    field.value = `${field.value.slice(0, start)}${inserted}${field.value.slice(caret)}`;
    const at = start + inserted.length;
    field.setSelectionRange(at, at);
    field.focus();
    this.picked.set(person.name, person.userId);
    this.text.set(field.value);
    this.query.set(null);
  }

  /** (A click on a name in the list blurs the box first.) */
  protected closeSoon(): void {
    setTimeout(() => this.query.set(null), 150);
  }

  protected send(): void {
    const body = this.text().trim();
    if (body === '' || this.comments.busy()) return;
    const mentions = [...this.picked]
      .filter(([name]) => body.includes(`@${name}`))
      .map(([, userId]) => userId);
    this.submitted.emit({ body, mentions: [...new Set(mentions)] });
  }

  /** Empties the box, after what was in it was sent. */
  clear(): void {
    this.text.set('');
    this.picked.clear();
    this.field().nativeElement.value = '';
  }
}
