import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  type DiagramDto,
  type DiagramVersionDto,
  type UpdateDiagramDto,
  textHash,
} from '@freagram/shared';
import { DiagramsApi } from '../../core/api/diagrams.api';
import { CollabConnector } from '../../core/collab/collab-session';
import { FakeCollabConnector, aCollabUser } from '../../core/collab/testing';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { ToastService } from '../../core/ui/toast';
import {
  AUTOSAVE_DEBOUNCE_MS,
  EditorStore,
  LIVE_CONNECT_TIMEOUT_MS,
  RENDER_DEBOUNCE_MS,
} from './editor.store';
import { FakeRenderer, aDiagram, httpError } from './testing';

const CODE = 'flowchart TD\n  A --> B\n';

/** The REST API, as far as live editing still uses it. */
class FakeApi {
  server: DiagramDto = aDiagram();
  missing = false;
  readonly updates: UpdateDiagramDto[] = [];
  failNextUpdateWith: unknown = null;

  get = vi.fn(async () => {
    if (this.missing) throw httpError(404);
    return { ...this.server };
  });

  update = vi.fn(async (_id: string, body: UpdateDiagramDto) => {
    this.updates.push(body);
    if (this.failNextUpdateWith) {
      const error = this.failNextUpdateWith;
      this.failNextUpdateWith = null;
      throw error;
    }
    const { code, version: _version, checkpoint: _checkpoint, ...rest } = body;
    this.server = {
      ...this.server,
      ...rest,
      ...(code !== undefined && { code, version: this.server.version + 1 }),
    };
    return { ...this.server };
  });

  restore = vi.fn(async () => {
    this.server = { ...this.server, deletedAt: null };
    return { ...this.server };
  });
}

describe('EditorStore, editing live', () => {
  let api: FakeApi;
  let renderer: FakeRenderer;
  let connector: FakeCollabConnector;
  let store: EditorStore;
  let toasts: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    api = new FakeApi();
    renderer = new FakeRenderer();
    connector = new FakeCollabConnector();
    TestBed.configureTestingModule({
      providers: [
        EditorStore,
        { provide: DiagramsApi, useValue: api },
        { provide: MermaidRenderer, useValue: renderer },
        { provide: CollabConnector, useValue: connector },
      ],
    });
    store = TestBed.inject(EditorStore);
    toasts = TestBed.inject(ToastService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  /** Lets the store hear what the session has to report. */
  const heard = async () => {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
  };
  const afterRenderDebounce = () =>
    vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
  const session = () => connector.session;
  const typed = (text: string, at?: number) =>
    session().text.insert(at ?? session().text.length, text);

  /** Loaded, connected and in sync with the server's document. */
  async function live(
    overrides: Partial<DiagramDto> = {},
    sharedCode: string = overrides.code ?? CODE,
  ) {
    api.server = aDiagram({ code: CODE, ...overrides });
    await store.load('d1');
    session().serverSyncs(sharedCode);
    await heard();
  }

  describe('opening', () => {
    it('opens the shared document of the diagram it loaded', async () => {
      await store.load('d1');
      expect(connector.sessions).toHaveLength(1);
      expect(session().diagramId).toBe('d1');
      expect(session().canEdit).toBe(true);
      expect(store.liveState()).toBe('connecting');
    });

    it('shows what is stored, read-only, until the shared document arrives', async () => {
      await store.load('d1');
      expect(store.code()).toBe(CODE);
      expect(store.rendered()).not.toBeNull();
      expect(store.editable()).toBe(false);
      expect(store.collab()).toBeNull();

      session().serverSyncs(CODE);
      await heard();

      expect(store.liveState()).toBe('on');
      expect(store.editable()).toBe(true);
      expect(store.collab()?.text).toBe(session().text);
      expect(store.saveState()).toBe('saved');
    });

    it('takes the shared text, which may be ahead of what was stored', async () => {
      await live({}, `${CODE}  B --> C\n`);
      expect(store.code()).toBe(`${CODE}  B --> C\n`);
      await afterRenderDebounce();
      expect(renderer.calls.at(-1)?.code).toBe(`${CODE}  B --> C\n`);
    });

    it('lets a viewer watch, without being able to type', async () => {
      await live({ role: 'viewer', ownerName: 'Grace Hopper' });
      expect(session().canEdit).toBe(false);
      expect(store.liveState()).toBe('on');
      expect(store.editable()).toBe(false);

      session().someoneTypes('  B --> C\n');
      expect(store.code()).toBe(`${CODE}  B --> C\n`);
    });

    it('does not open a shared document for a diagram in the trash', async () => {
      api.server = aDiagram({ deletedAt: '2026-01-03T00:00:00.000Z' });
      await store.load('d1');
      expect(connector.sessions).toHaveLength(0);
      expect(store.liveState()).toBe('off');
    });

    it('opens one once the diagram is restored from the trash', async () => {
      api.server = aDiagram({ deletedAt: '2026-01-03T00:00:00.000Z' });
      await store.load('d1');
      await store.restore();
      expect(connector.sessions).toHaveLength(1);
      expect(store.liveState()).toBe('connecting');
    });

    it('closes the shared document when another diagram is opened, or the page is left', async () => {
      await live();
      const first = session();
      await store.load('d2');
      expect(first.destroyed).toBe(true);
      expect(connector.sessions).toHaveLength(2);

      TestBed.resetTestingModule();
      expect(connector.session.destroyed).toBe(true);
    });

    it('can be loaded from an effect without loading again and again', async () => {
      // Regression: opening a session used to be a reason to load anew.
      let runs = 0;
      TestBed.runInInjectionContext(() => {
        effect(() => {
          runs++;
          void store.load('d1');
        });
      });
      await heard();
      session().serverSyncs(CODE);
      await heard();
      await heard();

      expect(runs).toBe(1);
      expect(api.get).toHaveBeenCalledTimes(1);
      expect(connector.sessions).toHaveLength(1);
    });
  });

  describe('typing', () => {
    it('shows what others type, and draws it', async () => {
      await live();
      session().someoneTypes('  B --> C\n');

      expect(store.code()).toBe(`${CODE}  B --> C\n`);
      await afterRenderDebounce();
      expect(renderer.calls.at(-1)?.code).toBe(`${CODE}  B --> C\n`);
    });

    it('is "saving" from the first keystroke until the server has it stored', async () => {
      await live();
      typed('  B --> C\n');
      expect(store.code()).toBe(`${CODE}  B --> C\n`);
      expect(store.saveState()).toBe('saving');
      // Nothing is lost by leaving: the server has the keystrokes already.
      expect(store.hasUnsavedChanges()).toBe(false);

      session().serverSaves(2);
      await heard();

      expect(store.saveState()).toBe('saved');
      expect(store.diagram()?.version).toBe(2);
      expect(store.lastSavedAt()?.toISOString()).toBe(
        '2026-01-02T00:05:00.000Z',
      );
    });

    it('does not save through the REST API as well', async () => {
      await live();
      typed('  B --> C\n');
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS * 3);
      await store.save();
      expect(api.update).not.toHaveBeenCalled();
    });

    it('makes a toolbar action one small edit, which can be undone', async () => {
      await live();
      const at = session().text.toString().indexOf('B\n');
      const position = { before: at };

      store.setDirection('LR');

      expect(session().text.toString()).toBe('flowchart LR\n  A --> B\n');
      expect(session().serverText).toBe('flowchart LR\n  A --> B\n');
      expect(store.code()).toBe('flowchart LR\n  A --> B\n');
      // Only the two letters changed: everything after them stayed put.
      expect(session().text.toString().indexOf('B\n')).toBe(position.before);

      session().undoManager.undo();
      expect(store.code()).toBe(CODE);
    });

    it('asks the server for a history entry on an explicit save', async () => {
      await live();
      typed('  B --> C\n');
      await store.save({ checkpoint: true });
      expect(api.updates).toEqual([{ checkpoint: true }]);
    });

    it('says so when an explicit save cannot reach the server', async () => {
      await live();
      const error = vi.spyOn(toasts, 'error');
      session().connectionDrops();
      await heard();

      await store.save({ checkpoint: true });

      expect(api.update).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledWith(
        expect.stringContaining('You are offline'),
      );
    });
  });

  describe('when the connection drops', () => {
    it('keeps typing possible, and warns before the page is left', async () => {
      await live();
      session().connectionDrops();
      await heard();
      expect(store.saveState()).toBe('saved');
      expect(store.liveConnected()).toBe(false);
      expect(store.editable()).toBe(true);

      typed('  B --> C\n');
      expect(store.saveState()).toBe('offline');
      expect(store.hasUnsavedChanges()).toBe(true);
      expect(session().serverText).toBe(CODE);
    });

    it('sends what was typed meanwhile when it comes back, merged with what others did', async () => {
      await live();
      session().connectionDrops();
      await heard();
      typed('  B --> C\n');
      session().someoneTypes('%% reviewed\n', 0);

      session().connectionReturns();
      await heard();

      const merged = `%% reviewed\n${CODE}  B --> C\n`;
      expect(store.code()).toBe(merged);
      expect(session().serverText).toBe(merged);
      expect(store.saveState()).toBe('saving');
      expect(store.hasUnsavedChanges()).toBe(false);

      session().serverSaves(2);
      await heard();
      expect(store.saveState()).toBe('saved');
    });

    it('leaves retrying to the connection itself', async () => {
      await live();
      session().connectionDrops();
      await heard();
      typed('x');
      store.retrySave();
      expect(api.update).not.toHaveBeenCalled();
      expect(store.saveState()).toBe('offline');
    });
  });

  describe('what the server reports', () => {
    it('takes over a title, theme or layout somebody else changed', async () => {
      await live();
      const drawn = renderer.calls.length;

      session().serverSays({ title: 'Checkout v2', theme: 'forest' });
      await heard();

      expect(store.diagram()).toMatchObject({
        title: 'Checkout v2',
        theme: 'forest',
        layout: 'elk',
      });
      expect(renderer.calls.length).toBe(drawn + 1);
      expect(renderer.calls.at(-1)?.theme).toBe('forest');
    });

    it('does not let an older report undo a change made here a moment ago', async () => {
      await live();
      void store.setTheme('forest');
      void store.rename('Mine');
      expect(store.diagram()).toMatchObject({ theme: 'forest', title: 'Mine' });

      // A save by somebody else is reported while the change is under way.
      session().serverSays({ version: 2 });
      await heard();

      expect(store.diagram()).toMatchObject({
        theme: 'forest',
        title: 'Mine',
        version: 2,
      });
    });

    it('keeps the version in step, for the history panel and later requests', async () => {
      await live();
      session().someoneTypes('x');
      session().serverSaves(7);
      await heard();
      expect(store.diagram()?.version).toBe(7);
      expect(store.saveState()).toBe('saved');
    });
  });

  describe('looking at a past version', () => {
    const past: DiagramVersionDto = {
      id: 'v1',
      diagramId: 'd1',
      version: 1,
      title: 'Checkout flow',
      reason: 'edit',
      via: 'web',
      authorName: 'Ada Lovelace',
      authorUserId: 'u1',
      sizeBytes: 10,
      createdAt: '2026-01-01T00:00:00.000Z',
      isCurrent: false,
      code: 'flowchart TD\n  Old --> Version\n',
    };

    it('takes the editor off the shared document, so the old text cannot leak into it', async () => {
      await live();
      store.showPreview(past);

      expect(store.collab()).toBeNull();
      expect(store.editable()).toBe(false);
      expect(store.shownCode()).toBe(past.code);

      // Meanwhile, the others carry on.
      session().someoneTypes('  B --> C\n');
      expect(store.shownCode()).toBe(past.code);

      store.showPreview(null);
      expect(store.collab()?.text).toBe(session().text);
      expect(store.shownCode()).toBe(`${CODE}  B --> C\n`);
      expect(session().serverText).toBe(`${CODE}  B --> C\n`);
    });

    it('lets a restored version arrive through the shared document', async () => {
      await live();
      store.showPreview(past);

      // The server restores, tells everyone, then answers the request.
      session().someoneRewrites(past.code);
      store.adoptServerState(aDiagram({ code: past.code, version: 2 }));

      expect(store.preview()).toBeNull();
      expect(store.code()).toBe(past.code);
      expect(session().text.toString()).toBe(past.code);
      expect(store.diagram()?.version).toBe(2);
    });
  });

  describe('who else is here', () => {
    it('lists the other people, one entry each', async () => {
      await live();
      expect(store.people()).toEqual([]);

      const grace = aCollabUser({ id: 'u2', name: 'Grace Hopper' });
      session().someoneIs(grace);
      session().someoneIs(grace); // the same person in a second tab
      session().someoneIs(
        aCollabUser({ id: 'u3', name: 'Alan Turing', canEdit: false }),
      );
      // This very person in another tab is not "somebody else".
      session().someoneIs(aCollabUser({ id: 'u1' }));

      expect(store.people().map((person) => person.name)).toEqual([
        'Alan Turing',
        'Grace Hopper',
      ]);
    });

    it('forgets them when they leave', async () => {
      await live();
      const id = session().someoneIs(
        aCollabUser({ id: 'u2', name: 'Grace Hopper' }),
      );
      session().someoneIs(null, id);
      expect(store.people()).toEqual([]);
    });
  });

  describe('when live editing cannot go on', () => {
    it('says the diagram is gone when it is', async () => {
      await live();
      const gone = session();
      api.missing = true;
      gone.serverEnds('gone');
      await heard();

      expect(gone.destroyed).toBe(true);
      expect(store.loadState()).toBe('missing');
      expect(store.liveState()).toBe('off');
    });

    it('comes back with the new role when access has changed', async () => {
      await live();
      typed('x');
      api.server = aDiagram({ role: 'viewer', code: `${CODE}x`, version: 2 });
      session().serverEnds('access-changed');
      await heard();

      expect(connector.sessions).toHaveLength(2);
      expect(connector.sessions[0].destroyed).toBe(true);
      expect(session().canEdit).toBe(false);
      expect(store.canEdit()).toBe(false);
      // The page was never taken away.
      expect(store.loadState()).toBe('ready');
      expect(store.code()).toBe(`${CODE}x`);
    });

    it('starts again from a fresh copy when the server has rebuilt the document', async () => {
      await live();
      api.server = aDiagram({ code: `${CODE}  B --> C\n`, version: 3 });
      session().serverEnds('reset');
      await heard();

      expect(connector.sessions).toHaveLength(2);
      session().serverSyncs(`${CODE}  B --> C\n`, { version: 3, epoch: 2 });
      await heard();
      expect(store.liveState()).toBe('on');
      expect(store.code()).toBe(`${CODE}  B --> C\n`);
    });

    it('carries on through the REST API when the server will not take the connection', async () => {
      const info = vi.spyOn(toasts, 'info');
      await store.load('d1');
      session().serverEnds('unavailable');
      await heard();

      expect(store.liveState()).toBe('off');
      expect(store.editable()).toBe(true);
      expect(info).toHaveBeenCalledTimes(1);

      // Exactly as before there was live editing.
      store.edit(`${CODE}  B --> C\n`);
      expect(store.saveState()).toBe('unsaved');
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS + 10);
      expect(api.updates).toEqual([{ code: `${CODE}  B --> C\n`, version: 1 }]);
      expect(store.saveState()).toBe('saved');
    });

    it('gives up waiting for the shared document after a while', async () => {
      const info = vi.spyOn(toasts, 'info');
      await store.load('d1');
      const waiting = session();
      expect(store.editable()).toBe(false);

      await vi.advanceTimersByTimeAsync(LIVE_CONNECT_TIMEOUT_MS + 10);

      expect(waiting.destroyed).toBe(true);
      expect(store.liveState()).toBe('off');
      expect(store.editable()).toBe(true);
      expect(info).toHaveBeenCalledWith(
        expect.stringContaining('Live collaboration is not available'),
      );
      // …and does not try again behind the user's back.
      expect(connector.sessions).toHaveLength(1);
    });

    it('does not give up on a document that arrived in time', async () => {
      await live();
      await vi.advanceTimersByTimeAsync(LIVE_CONNECT_TIMEOUT_MS * 2);
      expect(store.liveState()).toBe('on');
      expect(session().destroyed).toBe(false);
    });
  });

  it('agrees with the server on what "saved" means', async () => {
    // The same fingerprint on both sides, or "Saved" would never show.
    await live();
    typed('日本語 😀\n');
    session().serverSays({ savedHash: textHash(`${CODE}日本語 😀\n`) });
    await heard();
    expect(store.saveState()).toBe('saved');
  });
});
