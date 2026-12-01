import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
  inject,
} from '@angular/core';
import { RotateCcw } from 'lucide';
import { Icon } from '../../core/ui/icon';
import { type Token, tokenize } from './spec-tokens';
import { I18n } from '../../core/i18n/i18n.service';

/** Somebody's cursor at the end of a line. */
export interface SpecCursor {
  name: string;
  agent: boolean;
}

interface SpecLine {
  tokens: Token[];
  cursor?: SpecCursor;
}

/**
 * The code of the homepage's diagram, coloured like in the editor and open
 * to typing: a transparent text area lies exactly over the coloured lines.
 */
@Component({
  selector: 'fg-spec-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar">
      <span class="fg-lettering">{{ label() }}</span>
      @if (edited()) {
        <button
          type="button"
          class="spec__reset"
          (click)="resetRequested.emit()"
        >
          <fg-icon [icon]="icons.reset" [size]="12" />
          {{ t('Reset') }}
        </button>
      } @else {
        <span class="hint fg-lettering">{{ t('Type here') }}</span>
      }
    </div>
    <div class="editor">
      <pre
        #shown
        class="code"
        aria-hidden="true"
      ><code>@for (line of lines(); track $index) {<span class="code__line" [class.is-pointed]="$index === pointed()"><span class="code__number">{{ $index + 1 }}</span>@for (token of line.tokens; track $index) {<span [class]="'t-' + token.kind">{{ token.text }}</span>}@if (line.cursor; as cursor) {<span class="cursor" [class.cursor--agent]="cursor.agent"><span class="cursor__flag">{{ cursor.name }}</span></span>}
</span>}</code></pre>
      <textarea
        #field
        class="field"
        [attr.aria-label]="
          t('The code of the diagram. Change it and the drawing follows.')
        "
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        wrap="off"
        [value]="code()"
        (input)="codeChange.emit(field.value)"
        (scroll)="follow(field)"
        (pointermove)="point($event, field)"
        (pointerleave)="hovered.set(null)"
        (keyup)="caret(field)"
        (click)="caret(field)"
        (focus)="caret(field)"
        (blur)="typing.set(null)"
      ></textarea>
    </div>
    @if (problem(); as issue) {
      <p class="spec__problem" role="status">
        @if (issue.line !== null) {
          <strong>{{ t('Line {n}', { n: issue.line }) }}</strong>
        }
        {{ issue.message }}
      </p>
    }
  `,
  styles: `
    :host {
      --_gutter: 2.5rem;
      --_pad: var(--fg-space-3);

      display: block;
    }

    // What this is, and that it can be typed in.
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--fg-space-3);
      min-height: var(--fg-space-8);
      padding: 0 var(--fg-space-3);
      border-bottom: var(--fg-rule-width) solid var(--fg-rule);
      color: var(--fg-primary);
    }

    .hint {
      padding: 0 var(--fg-space-2);
      background: var(--fg-highlight);
      color: var(--fg-on-highlight);
      line-height: 1.25rem;
    }

    .spec__reset {
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-1);
      padding: 0 var(--fg-space-2);
      color: var(--fg-primary);
      font-size: var(--fg-text-sm);
      font-weight: 700;
      line-height: 1.5rem;
      cursor: pointer;

      &:hover {
        background: var(--fg-primary-soft);
      }
    }

    .spec__problem {
      margin: 0;
      padding: var(--fg-space-2) var(--fg-space-3);
      border-top: var(--fg-rule-width) solid var(--fg-danger);
      background: var(--fg-danger-soft);
      color: var(--fg-text);
      font-size: var(--fg-text-sm);
      overflow-wrap: anywhere;

      strong {
        color: var(--fg-danger);
      }
    }

    .editor {
      position: relative;
      font-family: var(--fg-font-mono);
      font-size: var(--fg-text-sm);
      line-height: 1.5rem;
    }

    .code,
    .code code {
      font: inherit;
    }

    .code {
      margin: 0;
      padding: var(--_pad) var(--_pad) var(--_pad) 0;
      overflow: hidden;
      white-space: pre;
      tab-size: 2;
    }

    .code__line {
      display: block;
      transition: background-color var(--fg-duration-fast) var(--fg-ease);

      // The line under the pointer or the caret: marked, like its element
      // on the drawing.
      &.is-pointed {
        background: var(--fg-highlight-soft);
      }
    }

    .code__number {
      display: inline-block;
      width: var(--_gutter);
      padding-right: var(--fg-space-3);
      color: var(--fg-text-subtle);
      text-align: right;
      user-select: none;
    }

    .t-keyword {
      color: var(--fg-code-keyword);
      font-weight: 700;
    }

    .t-operator {
      color: var(--fg-code-operator);
    }

    .t-string {
      color: var(--fg-code-string);
    }

    .t-bracket {
      color: var(--fg-code-bracket);
    }

    .t-name {
      color: var(--fg-code-name);
    }

    // What is typed goes into this text area; what is seen is the coloured
    // copy underneath it.
    .field {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: var(--_pad) var(--_pad) var(--_pad) var(--_gutter);
      border: 0;
      background: transparent;
      color: transparent;
      font: inherit;
      letter-spacing: inherit;
      overflow: auto;
      resize: none;
      white-space: pre;
      tab-size: 2;

      &::selection {
        background: color-mix(in srgb, var(--fg-highlight) 55%, transparent);
        color: transparent;
      }

      &:focus-visible {
        outline: 2px solid var(--fg-focus-ring);
        outline-offset: -2px;
      }
    }

    // The signature: somebody else's cursor, with their name on a flag.
    .cursor {
      --_ink: var(--fg-primary);
      --_on: var(--fg-on-primary);

      position: relative;
      display: inline-block;
      width: 2px;
      height: 1.125rem;
      margin-left: 1px;
      background: var(--_ink);
      vertical-align: text-bottom;
    }

    .cursor--agent {
      --_ink: var(--fg-accent);
      --_on: var(--fg-surface);
    }

    .cursor__flag {
      position: absolute;
      top: 1px;
      left: 2px;
      padding: 0 var(--fg-space-1);
      background: var(--_ink);
      color: var(--_on);
      font-family: var(--fg-font-sans);
      font-size: 0.6875rem;
      font-weight: 700;
      line-height: 1rem;
    }

    // Phones zoom into anything typed smaller than 16px.
    @media (pointer: coarse) {
      .editor {
        font-size: 1rem;
      }
    }
  `,
})
export class SpecEditor {
  protected readonly t = inject(I18n).t;
  readonly code = input.required<string>();
  /** Who is typing where, by line (counted from 0). */
  readonly cursors = input<Readonly<Record<number, SpecCursor>>>({});

  /** What the spec is called, on its bar. */
  readonly label = input('Spec');
  /** The code is no longer what the page came with: "Reset" is offered. */
  readonly edited = input(false);
  /** Why the code does not draw, when it does not. */
  readonly problem = input<{ line: number | null; message: string } | null>(
    null,
  );

  readonly codeChange = output<string>();
  readonly resetRequested = output<void>();

  protected readonly icons = { reset: RotateCcw };

  private readonly shown = viewChild.required<ElementRef<HTMLElement>>('shown');

  protected readonly hovered = signal<number | null>(null);
  protected readonly typing = signal<number | null>(null);
  /** The line somebody points at; without a pointer, the line of the caret. */
  readonly pointed = computed(() => this.hovered() ?? this.typing());

  protected readonly lines = computed<SpecLine[]>(() =>
    this.code()
      .split('\n')
      .map((line, index) => ({
        tokens: tokenize(line),
        cursor: this.cursors()[index],
      })),
  );

  /** The coloured copy scrolls with the text area above it. */
  protected follow(field: HTMLTextAreaElement): void {
    const shown = this.shown().nativeElement;
    shown.scrollTop = field.scrollTop;
    shown.scrollLeft = field.scrollLeft;
  }

  protected point(event: PointerEvent, field: HTMLTextAreaElement): void {
    if (event.pointerType === 'touch') return;
    const style = getComputedStyle(field);
    const lineHeight = Number.parseFloat(style.lineHeight) || 24;
    const top = Number.parseFloat(style.paddingTop) || 0;
    const line = Math.floor(
      (event.offsetY + field.scrollTop - top) / lineHeight,
    );
    const last = this.lines().length - 1;
    this.hovered.set(line >= 0 && line <= last ? line : null);
  }

  protected caret(field: HTMLTextAreaElement): void {
    const before = field.value.slice(0, field.selectionStart ?? 0);
    this.typing.set(before.split('\n').length - 1);
  }
}
