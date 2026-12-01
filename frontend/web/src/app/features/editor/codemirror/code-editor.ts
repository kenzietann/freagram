import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  isolateHistory,
  redo,
  undo,
} from '@codemirror/commands';
import {
  bracketMatching,
  indentOnInput,
  indentUnit,
} from '@codemirror/language';
import { type Diagnostic, lintGutter, setDiagnostics } from '@codemirror/lint';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import {
  Compartment,
  EditorState,
  type Extension,
  StateEffect,
  StateField,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import type { DiagramError } from '@freagram/shared';
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next';
import type { CollabBinding } from '../../../core/collab/collab-session';
import { mermaidCompletions } from './mermaid-completions';
import { mermaid } from './mermaid-language';
import { I18n } from '../../../core/i18n/i18n.service';

/** Marks the stretch of source that belongs to what is selected on the canvas. */
const setHighlight = StateEffect.define<{ from: number; to: number } | null>();
const highlightMark = Decoration.mark({ class: 'cm-fg-selected' });
const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, transaction) {
    let next = marks.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setHighlight)) continue;
      const range = effect.value;
      const length = transaction.newDoc.length;
      next =
        range && range.from < range.to && range.to <= length
          ? Decoration.set([highlightMark.range(range.from, range.to)])
          : Decoration.none;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Colours are CSS custom properties, so the editor follows the app theme. */
const theme = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--fg-text)',
    backgroundColor: 'var(--fg-surface)',
    fontSize: '13px',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--fg-font-mono)',
    lineHeight: '1.6',
    overflow: 'auto',
  },
  // Room above the first line for the name on somebody else's caret.
  '.cm-content': { caretColor: 'var(--fg-primary)', padding: '20px 0 12px' },
  '.cm-line': { padding: '0 16px 0 8px' },
  '.cm-gutters': {
    backgroundColor: 'var(--fg-surface)',
    color: 'var(--fg-text-subtle)',
    border: 'none',
    borderRight: '1px solid var(--fg-border)',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 10px 0 12px',
    minWidth: '2.5em',
  },
  '.cm-activeLine': {
    backgroundColor: 'color-mix(in srgb, var(--fg-primary) 7%, transparent)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--fg-text)',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--fg-primary)',
    borderLeftWidth: '2px',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    {
      backgroundColor: 'color-mix(in srgb, var(--fg-primary) 26%, transparent)',
    },
  '.cm-selectionMatch': {
    backgroundColor: 'color-mix(in srgb, var(--fg-highlight) 45%, transparent)',
  },
  // What is selected on the canvas, where it is written.
  '.cm-fg-selected': {
    backgroundColor: 'color-mix(in srgb, var(--fg-primary) 18%, transparent)',
    borderRadius: '0',
    boxShadow:
      '0 0 0 1px color-mix(in srgb, var(--fg-primary) 45%, transparent)',
  },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'color-mix(in srgb, var(--fg-primary) 22%, transparent)',
    outline: '1px solid var(--fg-primary)',
  },
  // Syntax errors: a wavy underline in the text and a marker in the gutter.
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--fg-danger)',
    textDecorationSkipInk: 'none',
    textUnderlineOffset: '3px',
  },
  '.cm-gutter-lint': { width: '14px' },
  '.cm-gutter-lint .cm-gutterElement': { padding: '0 0 0 4px' },
  '.cm-tooltip': {
    backgroundColor: 'var(--fg-overlay)',
    border: '1px solid var(--fg-border-strong)',
    borderRadius: 'var(--fg-radius-md)',
    boxShadow: 'var(--fg-shadow-overlay)',
    color: 'var(--fg-text)',
    overflow: 'hidden',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {
    fontFamily: 'var(--fg-font-sans)',
    fontSize: '13px',
    maxHeight: '16em',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '4px 10px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: 'var(--fg-primary-soft)',
    color: 'var(--fg-text)',
  },
  '.cm-completionDetail': {
    color: 'var(--fg-text-muted)',
    fontStyle: 'normal',
    marginLeft: '1em',
  },
  '.cm-completionIcon': { opacity: '0.7' },
  '.cm-diagnostic': {
    fontFamily: 'var(--fg-font-sans)',
    padding: '6px 10px',
    whiteSpace: 'pre-wrap',
  },
  '.cm-diagnostic-error': { border: '1px solid var(--fg-danger)' },
  '.cm-panels': {
    backgroundColor: 'var(--fg-surface-2)',
    color: 'var(--fg-text)',
    borderColor: 'var(--fg-border)',
  },
  '.cm-panels input, .cm-panels button': { font: 'inherit' },
  '.cm-searchMatch': {
    backgroundColor: 'color-mix(in srgb, var(--fg-highlight) 45%, transparent)',
  },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'var(--fg-highlight)',
  },
  // Other people's carets: a bar in their colour. Their name shows above it
  // while the caret is moving and when it is pointed at (see the
  // `fg-caret-name` keyframes): always there, it would hide the line above.
  '.cm-ySelectionCaret': {
    borderLeftWidth: '1px',
    borderRightWidth: '1px',
  },
  '.cm-ySelectionCaretDot': {
    width: '6px',
    height: '6px',
    top: '-3px',
    left: '-3px',
  },
  '.cm-ySelectionInfo': {
    top: '-1.5em',
    left: '-1px',
    padding: '1px 6px',
    borderRadius: '0',
    color: '#fff',
    fontFamily: 'var(--fg-font-sans)',
    fontSize: '11px',
    fontWeight: '600',
    lineHeight: '1.4',
    opacity: '0',
    animation: 'fg-caret-name 3.5s var(--fg-ease)',
    pointerEvents: 'none',
  },
  '.cm-ySelectionCaret:hover > .cm-ySelectionInfo': {
    opacity: '1',
    animation: 'none',
  },
  '.cm-ySelectionCaret:hover > .cm-ySelectionCaretDot': {
    transform: 'none',
  },
});

/**
 * The Mermaid source editor: CodeMirror 6 with syntax highlighting, line
 * numbers, autocomplete with snippets, search, and inline error markers.
 *
 * It works in one of two ways. On its own, `value` is the document and
 * `valueChange` reports what is typed. Bound to a shared document
 * (`collab`), that document is the text: typing goes into it, other
 * people's edits and cursors come out of it, undo takes back only one's own
 * changes — and `value` / `valueChange` play no part.
 *
 * Tab indents (as in every code editor). To leave the editor with the
 * keyboard press Escape, then Tab — announced through `aria-describedby`.
 */
@Component({
  selector: 'fg-code-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #host class="host"></div>
    <p class="fg-visually-hidden" id="code-editor-help">
      {{ t('Press Escape, then Tab to move focus out of the editor.') }}
    </p>
  `,
  styles: `
    :host {
      display: block;
      min-height: 0;
      height: 100%;
    }

    .host {
      height: 100%;
    }
  `,
})
export class CodeEditor {
  protected readonly t = inject(I18n).t;
  /** The document. Changes from outside are applied as minimal edits. */
  readonly value = input.required<string>();
  readonly readOnly = input(false);
  /** The current syntax error, if any, to mark in the text and the gutter. */
  readonly error = input<DiagramError | null>(null);
  /** The shared document to edit together with others, if any. */
  readonly collab = input<CollabBinding | null>(null);
  /** A stretch of the source to mark (and bring into view). */
  readonly highlight = input<{ from: number; to: number } | null>(null);

  readonly valueChange = output<string>();
  /** Cmd/Ctrl+S. */
  readonly saveRequested = output<void>();
  /** Cmd/Ctrl+\\ */
  readonly togglePanelRequested = output<void>();
  /** Where the caret is, whenever the person moves it in the editor. */
  readonly caretMoved = output<number>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly readOnlyCompartment = new Compartment();
  /** Undo history: the editor's own, or the shared document's. */
  private readonly historyCompartment = new Compartment();
  /** The shared document the editor is bound to right now. */
  private bound: CollabBinding | null = null;
  private view: EditorView | null = null;
  /** True while a programmatic change is being applied (not a user edit). */
  private applyingExternalChange = false;

  constructor() {
    afterNextRender(() => this.create());
    inject(DestroyRef).onDestroy(() => this.view?.destroy());

    effect(() => {
      const value = this.value();
      untracked(() => this.syncDocument(value));
    });
    effect(() => {
      const readOnly = this.readOnly();
      this.view?.dispatch({
        effects: this.readOnlyCompartment.reconfigure(
          this.readOnlyExtension(readOnly),
        ),
      });
    });
    effect(() => {
      const collab = this.collab();
      untracked(() => this.bind(collab));
    });
    effect(() => {
      const error = this.error();
      untracked(() => this.showError(error));
    });
    effect(() => {
      const range = this.highlight();
      untracked(() => this.showHighlight(range));
    });
  }

  /** Takes back the last change (this person's own, when editing together). */
  undo(): void {
    const view = this.view;
    if (!view) return;
    if (this.bound) this.bound.undoManager.undo();
    else undo(view);
  }

  redo(): void {
    const view = this.view;
    if (!view) return;
    if (this.bound) this.bound.undoManager.redo();
    else redo(view);
  }

  focus(): void {
    this.view?.focus();
  }

  /** Moves the caret to a line (1-based) and scrolls it into view. */
  goToLine(line: number, column = 0): void {
    const view = this.view;
    if (!view) return;
    const target = view.state.doc.line(
      Math.min(Math.max(1, line), view.state.doc.lines),
    );
    const position = Math.min(target.from + column, target.to);
    view.dispatch({
      selection: { anchor: position },
      effects: EditorView.scrollIntoView(position, { y: 'center' }),
    });
    view.focus();
  }

  private create(): void {
    this.bound = this.collab();
    this.view = new EditorView({
      parent: this.host().nativeElement,
      state: EditorState.create({
        doc: this.bound ? this.bound.text.toString() : this.value(),
        extensions: [
          lineNumbers(),
          lintGutter(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          this.historyCompartment.of(this.historyExtension(this.bound)),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightSelectionMatches(),
          EditorState.tabSize.of(4),
          indentUnit.of('    '),
          mermaid(),
          autocompletion({ override: [mermaidCompletions], icons: true }),
          keymap.of([
            {
              key: 'Mod-s',
              preventDefault: true,
              run: () => {
                this.saveRequested.emit();
                return true;
              },
            },
            {
              key: 'Mod-\\',
              preventDefault: true,
              run: () => {
                this.togglePanelRequested.emit();
                return true;
              },
            },
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...searchKeymap,
            ...defaultKeymap,
            indentWithTab,
          ]),
          theme,
          EditorView.contentAttributes.of({
            'aria-label': 'Mermaid source',
            'aria-describedby': 'code-editor-help',
            spellcheck: 'false',
            autocapitalize: 'off',
          }),
          this.readOnlyCompartment.of(this.readOnlyExtension(this.readOnly())),
          highlightField,
          EditorView.updateListener.of((update) => {
            // Only what the person does in the editor: not edits arriving
            // from elsewhere, which move the caret along too.
            if (
              update.selectionSet &&
              update.view.hasFocus &&
              update.transactions.some((transaction) =>
                transaction.isUserEvent('select'),
              )
            ) {
              this.caretMoved.emit(update.state.selection.main.head);
            }
          }),
          EditorView.updateListener.of((update) => {
            // Bound to a shared document, changes are reported by it.
            if (
              update.docChanged &&
              !this.applyingExternalChange &&
              !this.bound
            ) {
              this.valueChange.emit(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    this.showError(this.error());
    this.showHighlight(this.highlight());
  }

  private showHighlight(range: { from: number; to: number } | null): void {
    const view = this.view;
    if (!view) return;
    const fits = range && range.to <= view.state.doc.length;
    view.dispatch({
      effects: [
        setHighlight.of(fits ? range : null),
        // Bring it into view — unless the person is typing here.
        ...(fits && !view.hasFocus
          ? [EditorView.scrollIntoView(range.from, { y: 'nearest' })]
          : []),
      ],
    });
  }

  private readOnlyExtension(readOnly: boolean): Extension {
    return [
      EditorState.readOnly.of(readOnly),
      EditorView.editable.of(!readOnly),
    ];
  }

  /**
   * Undo and redo. On its own, the editor keeps its own history. Bound to a
   * shared document, the binding brings one that only knows this person's
   * edits — the editor's own would happily "undo" what others typed.
   */
  private historyExtension(collab: CollabBinding | null): Extension {
    return collab
      ? [
          yCollab(collab.text, collab.awareness, {
            undoManager: collab.undoManager,
          }),
          keymap.of(yUndoManagerKeymap),
        ]
      : [history(), keymap.of(historyKeymap)];
  }

  /**
   * Binds the editor to a shared document, or releases it again.
   *
   * The binding copies every change made in the editor into the shared
   * document. So it is taken off before the text is swapped, and put on
   * only once editor and document hold the same text.
   */
  private bind(collab: CollabBinding | null): void {
    const view = this.view;
    if (!view || collab === this.bound) return;
    this.bound = null;
    this.applyingExternalChange = true;
    try {
      view.dispatch({ effects: this.historyCompartment.reconfigure([]) });
      this.replaceDocument(collab ? collab.text.toString() : this.value());
      view.dispatch({
        effects: this.historyCompartment.reconfigure(
          this.historyExtension(collab),
        ),
      });
    } finally {
      this.applyingExternalChange = false;
    }
    this.bound = collab;
    this.showError(this.error());
  }

  /**
   * Brings the editor in line with `value` by replacing only the part that
   * differs, which keeps the caret and scroll position where they were.
   */
  private syncDocument(value: string): void {
    // Bound to a shared document, that is where the text comes from.
    if (this.bound) return;
    this.applyingExternalChange = true;
    try {
      this.replaceDocument(value);
    } finally {
      this.applyingExternalChange = false;
    }
  }

  private replaceDocument(value: string): void {
    const view = this.view;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;

    let start = 0;
    const limit = Math.min(current.length, value.length);
    while (
      start < limit &&
      current.charCodeAt(start) === value.charCodeAt(start)
    )
      start++;
    let endCurrent = current.length;
    let endValue = value.length;
    while (
      endCurrent > start &&
      endValue > start &&
      current.charCodeAt(endCurrent - 1) === value.charCodeAt(endValue - 1)
    ) {
      endCurrent--;
      endValue--;
    }

    view.dispatch({
      changes: {
        from: start,
        to: endCurrent,
        insert: value.slice(start, endValue),
      },
      // One step of its own in the undo history: a change made with a
      // button is not part of the typing before or after it.
      annotations: isolateHistory.of('full'),
    });
  }

  private showError(error: DiagramError | null): void {
    const view = this.view;
    if (!view) return;
    const diagnostics: Diagnostic[] = [];
    if (error && error.line !== null) {
      const line = view.state.doc.line(
        Math.min(Math.max(1, error.line), view.state.doc.lines),
      );
      const indent = line.text.length - line.text.trimStart().length;
      const from = Math.min(
        line.from + Math.max(error.column ?? 0, indent),
        line.to,
      );
      diagnostics.push({
        // Underline from the reported column to the end of the line; a
        // zero-width range would be invisible.
        from: from < line.to ? from : line.from,
        to: Math.max(line.to, line.from),
        severity: 'error',
        message: error.detail
          ? `${error.message}\n${error.detail}`
          : error.message,
      });
    }
    view.dispatch(setDiagnostics(view.state, diagnostics));
  }
}
