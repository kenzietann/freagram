import { forEachDiagnostic } from '@codemirror/lint';
import { EditorView } from '@codemirror/view';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { CodeEditor } from './code-editor';

/** CodeMirror measures text; jsdom has no layout engine to measure with. */
function installLayoutStubs() {
  const rect = {
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  };
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => rect as DOMRect;
}

describe('CodeEditor', () => {
  let fixture: ComponentFixture<CodeEditor>;
  let changes: string[];

  const view = () => {
    const dom = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLElement>('.cm-editor');
    const found = dom && EditorView.findFromDOM(dom);
    if (!found) throw new Error('CodeMirror did not mount');
    return found;
  };
  const text = () => view().state.doc.toString();
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };

  async function render(value = 'flowchart TD\n  A --> B\n') {
    installLayoutStubs();
    await TestBed.configureTestingModule({
      imports: [CodeEditor],
    }).compileComponents();
    fixture = TestBed.createComponent(CodeEditor);
    fixture.componentRef.setInput('value', value);
    changes = [];
    fixture.componentInstance.valueChange.subscribe((change) =>
      changes.push(change),
    );
    await settle();
  }

  it('mounts CodeMirror with the document and an accessible name', async () => {
    await render();
    expect(text()).toBe('flowchart TD\n  A --> B\n');
    const content = view().contentDOM;
    expect(content.getAttribute('aria-label')).toBe('Mermaid source');
    expect(content.getAttribute('aria-describedby')).toBe('code-editor-help');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#code-editor-help')
        ?.textContent,
    ).toContain('Escape, then Tab');
    // Line numbers and syntax highlighting are on.
    expect(view().dom.querySelector('.cm-lineNumbers')).not.toBeNull();
    expect(view().contentDOM.querySelector('span[class]')).not.toBeNull();
  });

  it('reports what the user types', async () => {
    await render();
    view().dispatch({
      changes: { from: text().length, insert: '  B --> C\n' },
    });
    expect(changes).toEqual(['flowchart TD\n  A --> B\n  B --> C\n']);
  });

  it('applies outside changes as minimal edits, without echoing them back', async () => {
    await render('flowchart TD\n  A --> B\n  B --> C\n');
    // Caret inside the last line, which the outside change does not touch.
    view().dispatch({ selection: { anchor: text().length - 3 } });

    fixture.componentRef.setInput(
      'value',
      'flowchart LR\n  A --> B\n  B --> C\n',
    );
    await settle();

    expect(text()).toBe('flowchart LR\n  A --> B\n  B --> C\n');
    expect(changes).toEqual([]);
    expect(view().state.selection.main.anchor).toBe(text().length - 3);
  });

  it('can be made read-only', async () => {
    await render();
    expect(view().state.readOnly).toBe(false);
    fixture.componentRef.setInput('readOnly', true);
    await settle();
    expect(view().state.readOnly).toBe(true);
    expect(view().contentDOM.getAttribute('contenteditable')).toBe('false');
  });

  it('marks the error on its line and clears the mark again', async () => {
    await render('flowchart TD\n  A --> B\n    B -> -> C\n');
    const diagnostics = () => {
      const found: Array<{ from: number; to: number; message: string }> = [];
      forEachDiagnostic(view().state, (diagnostic, from, to) =>
        found.push({ from, to, message: diagnostic.message }),
      );
      return found;
    };

    fixture.componentRef.setInput('error', {
      message: 'Parse error',
      detail: "Expecting 'NEWLINE'",
      line: 3,
      column: 0,
    });
    await settle();
    const line = view().state.doc.line(3);
    expect(diagnostics()).toEqual([
      // From the first non-blank character to the end of the line.
      {
        from: line.from + 4,
        to: line.to,
        message: "Parse error\nExpecting 'NEWLINE'",
      },
    ]);

    fixture.componentRef.setInput('error', null);
    await settle();
    expect(diagnostics()).toEqual([]);
  });

  it('copes with an error position outside the document', async () => {
    await render('pie\n');
    fixture.componentRef.setInput('error', {
      message: 'Oops',
      detail: null,
      line: 99,
      column: 400,
    });
    await expect(settle()).resolves.toBeUndefined();
    fixture.componentRef.setInput('error', {
      message: 'No position',
      detail: null,
      line: null,
      column: null,
    });
    await expect(settle()).resolves.toBeUndefined();
  });

  it('asks to save on Ctrl/Cmd+S and to toggle the panel on Ctrl/Cmd+\\', async () => {
    await render();
    let saves = 0;
    let toggles = 0;
    fixture.componentInstance.saveRequested.subscribe(() => saves++);
    fixture.componentInstance.togglePanelRequested.subscribe(() => toggles++);
    const press = (key: string) =>
      view().contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    press('s');
    press('\\');
    expect({ saves, toggles }).toEqual({ saves: 1, toggles: 1 });
  });

  describe('working with the canvas', () => {
    const marked = () =>
      [...view().contentDOM.querySelectorAll('.cm-fg-selected')]
        .map((mark) => mark.textContent)
        .join('');

    it('marks the stretch of source it is asked to, and no other', async () => {
      await render('flowchart TD\n  A[Start] --> B\n');
      expect(marked()).toBe('');
      const from = text().indexOf('A[Start]');
      fixture.componentRef.setInput('highlight', { from, to: from + 8 });
      await settle();
      expect(marked()).toBe('A[Start]');

      fixture.componentRef.setInput('highlight', {
        from: text().indexOf('-->'),
        to: text().indexOf('-->') + 3,
      });
      await settle();
      expect(marked()).toBe('-->');

      fixture.componentRef.setInput('highlight', null);
      await settle();
      expect(marked()).toBe('');
    });

    it('marks nothing where the text is shorter than the stretch', async () => {
      await render('flowchart TD\n');
      fixture.componentRef.setInput('highlight', { from: 5, to: 500 });
      await settle();
      expect(marked()).toBe('');
    });

    it('keeps the mark on its text while typing goes on before it', async () => {
      await render('flowchart TD\n  A[Start] --> B\n');
      const from = text().indexOf('B');
      fixture.componentRef.setInput('highlight', { from, to: from + 1 });
      await settle();
      view().dispatch({ changes: { from: 0, insert: '%% a note\n' } });
      expect(marked()).toBe('B');
    });

    it('says where the person puts the caret, not where edits push it', async () => {
      await render('flowchart TD\n  A --> B\n');
      const moves: number[] = [];
      fixture.componentInstance.caretMoved.subscribe((at) => moves.push(at));
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      view().focus();

      view().dispatch({ selection: { anchor: 15 }, userEvent: 'select' });
      expect(moves).toEqual([15]);
      // Text arriving from elsewhere moves the caret along: nobody's choice.
      view().dispatch({
        changes: { from: 0, insert: '%% x\n' },
        selection: { anchor: 3 },
      });
      expect(moves).toEqual([15]);
      vi.restoreAllMocks();
    });

    it('does not report a caret that moves while the editor is not in use', async () => {
      await render('flowchart TD\n  A --> B\n');
      const moves: number[] = [];
      fixture.componentInstance.caretMoved.subscribe((at) => moves.push(at));
      view().contentDOM.blur();
      view().dispatch({ selection: { anchor: 4 }, userEvent: 'select' });
      expect(moves).toEqual([]);
    });

    it('takes back changes made from outside one at a time, however quickly they came', async () => {
      await render('flowchart TD\n  A --> B\n');
      fixture.componentRef.setInput(
        'value',
        'flowchart TD\n  A --> B\n  B --> C\n',
      );
      await settle();
      fixture.componentRef.setInput(
        'value',
        'flowchart TD\n  A --> B\n  B --> C\n  C --> D\n',
      );
      await settle();

      fixture.componentInstance.undo();
      expect(text()).toBe('flowchart TD\n  A --> B\n  B --> C\n');
      fixture.componentInstance.undo();
      expect(text()).toBe('flowchart TD\n  A --> B\n');
    });

    it('takes back the last change, and makes it again, when asked', async () => {
      await render('flowchart TD\n  A --> B\n');
      view().dispatch({
        changes: { from: text().length, insert: '  B --> C\n' },
        userEvent: 'input.type',
      });
      expect(text()).toContain('B --> C');

      fixture.componentInstance.undo();
      expect(text()).toBe('flowchart TD\n  A --> B\n');
      fixture.componentInstance.redo();
      expect(text()).toBe('flowchart TD\n  A --> B\n  B --> C\n');
      expect(changes.at(-1)).toBe('flowchart TD\n  A --> B\n  B --> C\n');
    });
  });

  it('moves the caret to a requested line', async () => {
    await render('flowchart TD\n  A --> B\n  B --> C\n');
    fixture.componentInstance.goToLine(3, 2);
    expect(view().state.selection.main.anchor).toBe(
      view().state.doc.line(3).from + 2,
    );
    fixture.componentInstance.goToLine(999);
    expect(
      view().state.doc.lineAt(view().state.selection.main.anchor).number,
    ).toBe(4);
  });
});
