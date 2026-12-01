import { redo, undo } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import * as Y from 'yjs';
import { FakeCollabSession, aCollabUser } from '../../../core/collab/testing';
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

const CODE = 'flowchart TD\n  A --> B\n';

describe('CodeEditor, bound to a shared document', () => {
  let fixture: ComponentFixture<CodeEditor>;
  let session: FakeCollabSession;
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
  /** What a key press in the editor does. */
  const type = (insert: string, from = text().length, to = from) =>
    view().dispatch({ changes: { from, to, insert }, userEvent: 'input.type' });
  const press = (key: string, modifiers: Partial<KeyboardEventInit> = {}) =>
    view().contentDOM.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...modifiers,
      }),
    );

  /** The editor on its own first, as the page shows it while connecting. */
  async function render(options: { bound?: boolean; value?: string } = {}) {
    installLayoutStubs();
    await TestBed.configureTestingModule({
      imports: [CodeEditor],
    }).compileComponents();
    session = new FakeCollabSession('d1', true);
    session.serverSyncs(CODE);
    fixture = TestBed.createComponent(CodeEditor);
    fixture.componentRef.setInput('value', options.value ?? CODE);
    if (options.bound !== false)
      fixture.componentRef.setInput('collab', session);
    changes = [];
    fixture.componentInstance.valueChange.subscribe((change) =>
      changes.push(change),
    );
    await settle();
  }

  afterEach(() => {
    fixture.destroy();
    session.destroy();
  });

  it('shows the shared text, whatever `value` says', async () => {
    await render({ value: 'something older' });
    expect(text()).toBe(CODE);
  });

  it('puts what is typed into the shared document — not into valueChange', async () => {
    await render();
    type('  B --> C\n');

    expect(session.text.toString()).toBe(`${CODE}  B --> C\n`);
    expect(session.serverText).toBe(`${CODE}  B --> C\n`);
    expect(changes).toEqual([]);
  });

  it('shows what others type, where they typed it', async () => {
    await render();
    view().dispatch({ selection: { anchor: text().length } });

    session.someoneTypes('%% reviewed\n', 0);

    expect(text()).toBe(`%% reviewed\n${CODE}`);
    // The caret stayed at the end of the text, behind the new line.
    expect(view().state.selection.main.head).toBe(text().length);
    expect(changes).toEqual([]);
  });

  it('ignores `value` while bound, so a stale value cannot overwrite the document', async () => {
    await render();
    session.someoneTypes('  B --> C\n');
    fixture.componentRef.setInput('value', 'an older text');
    await settle();

    expect(text()).toBe(`${CODE}  B --> C\n`);
    expect(session.serverText).toBe(`${CODE}  B --> C\n`);
  });

  it('undoes only what this person typed', async () => {
    await render();
    type('  mine\n');
    session.someoneTypes('%% theirs\n', 0);
    expect(text()).toBe(`%% theirs\n${CODE}  mine\n`);

    press('z', { ctrlKey: true });
    expect(text()).toBe(`%% theirs\n${CODE}`);
    // Nothing left of one's own to undo: the other person's line stays.
    press('z', { ctrlKey: true });
    expect(text()).toBe(`%% theirs\n${CODE}`);

    press('y', { ctrlKey: true });
    expect(text()).toBe(`%% theirs\n${CODE}  mine\n`);
    expect(session.serverText).toBe(text());
  });

  it('does not let the editor’s own history undo other people’s edits', async () => {
    await render();
    session.someoneTypes('%% theirs\n', 0);
    // The plain CodeMirror commands have nothing to work with.
    expect(undo(view())).toBe(false);
    expect(redo(view())).toBe(false);
    expect(text()).toBe(`%% theirs\n${CODE}`);
  });

  it('takes a toolbar edit made to the shared document, and can undo it', async () => {
    await render();
    session.replaceText('flowchart LR\n  A --> B\n');
    expect(text()).toBe('flowchart LR\n  A --> B\n');

    press('z', { ctrlKey: true });
    expect(text()).toBe(CODE);
  });

  it('undoes toolbar edits one at a time, however quickly they were made', async () => {
    await render();
    session.replaceText('flowchart LR\n  A --> B\n');
    session.replaceText('flowchart LR\n  A --> B\n  B --> C\n');

    press('z', { ctrlKey: true });
    expect(text()).toBe('flowchart LR\n  A --> B\n');
    press('z', { ctrlKey: true });
    expect(text()).toBe(CODE);
  });

  it('lets a read-only editor follow along', async () => {
    await render();
    fixture.componentRef.setInput('readOnly', true);
    await settle();

    session.someoneTypes('  B --> C\n');

    expect(text()).toBe(`${CODE}  B --> C\n`);
    expect(view().state.readOnly).toBe(true);
  });

  it('publishes where the caret is, for the others to see', async () => {
    await render();
    vi.spyOn(view(), 'hasFocus', 'get').mockReturnValue(true);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);

    view().dispatch({ selection: { anchor: 3, head: 9 } });

    const cursor = session.awareness.getLocalState()?.['cursor'] as {
      anchor: Y.RelativePosition;
      head: Y.RelativePosition;
    };
    const index = (position: Y.RelativePosition) =>
      Y.createAbsolutePositionFromRelativePosition(position, session.doc)
        ?.index;
    expect([index(cursor.anchor), index(cursor.head)]).toEqual([3, 9]);
  });

  it('draws other people’s carets with their name, in their colour', async () => {
    await render();
    const grace = aCollabUser({ id: 'u2', name: 'Grace Hopper' });
    const at = JSON.parse(
      JSON.stringify(Y.createRelativePositionFromTypeIndex(session.text, 5)),
    );
    const clientId = session.someoneIs(grace);
    session.awareness
      .getStates()
      .set(clientId, { user: grace, cursor: { anchor: at, head: at } });
    session.awareness.emit('change', [
      { added: [], updated: [clientId], removed: [] },
      'test',
    ]);

    const caret = view().dom.querySelector<HTMLElement>('.cm-ySelectionCaret');
    expect(caret?.querySelector('.cm-ySelectionInfo')?.textContent).toBe(
      'Grace Hopper',
    );
    expect(caret?.getAttribute('style')).toContain(grace.color);
  });

  describe('switching between its own text and the shared one', () => {
    it('binds to the shared document when it arrives', async () => {
      await render({
        bound: false,
        value: 'flowchart TD\n  Stored --> Text\n',
      });
      expect(text()).toBe('flowchart TD\n  Stored --> Text\n');

      fixture.componentRef.setInput('collab', session);
      await settle();

      expect(text()).toBe(CODE);
      // Swapping the text was not an edit to the shared document…
      expect(session.serverText).toBe(CODE);
      expect(changes).toEqual([]);
      // …and what is typed from now on is.
      type('x');
      expect(session.serverText).toBe(`${CODE}x`);
    });

    it('shows a past version without a letter of it reaching the shared document', async () => {
      await render();
      const past = 'flowchart TD\n  Old --> Version\n';

      // As the page does for a preview: off the document, on to the old text.
      fixture.componentRef.setInput('collab', null);
      fixture.componentRef.setInput('value', past);
      fixture.componentRef.setInput('readOnly', true);
      await settle();

      expect(text()).toBe(past);
      expect(session.text.toString()).toBe(CODE);
      expect(session.serverText).toBe(CODE);

      // Others carry on meanwhile; the preview does not move.
      session.someoneTypes('  B --> C\n');
      expect(text()).toBe(past);

      // Back to the present.
      fixture.componentRef.setInput('collab', session);
      fixture.componentRef.setInput('value', `${CODE}  B --> C\n`);
      fixture.componentRef.setInput('readOnly', false);
      await settle();

      expect(text()).toBe(`${CODE}  B --> C\n`);
      expect(session.serverText).toBe(`${CODE}  B --> C\n`);
      expect(changes).toEqual([]);
    });

    it('goes back to reporting changes itself once released for good', async () => {
      await render();
      fixture.componentRef.setInput('collab', null);
      await settle();

      type('  B --> C\n');

      expect(changes).toEqual([`${CODE}  B --> C\n`]);
      expect(session.text.toString()).toBe(CODE);
      // Its own undo history is back.
      expect(undo(view())).toBe(true);
      expect(text()).toBe(CODE);
    });

    it('moves to a new shared document when the old one is replaced', async () => {
      await render();
      const fresh = new FakeCollabSession('d1', true);
      fresh.serverSyncs('sequenceDiagram\n  A->>B: hi\n');

      fixture.componentRef.setInput('collab', fresh);
      await settle();
      type('  B->>A: hello\n');

      expect(fresh.serverText).toBe(
        'sequenceDiagram\n  A->>B: hi\n  B->>A: hello\n',
      );
      expect(session.serverText).toBe(CODE);
      fresh.destroy();
    });
  });
});
