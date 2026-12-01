import { TestBed } from '@angular/core/testing';
import type { DiagramDto, UpdateDiagramDto } from '@freagram/shared';
import { DiagramsApi } from '../../core/api/diagrams.api';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { ToastService } from '../../core/ui/toast';
import {
  AUTOSAVE_DEBOUNCE_MS,
  EditorStore,
  MAX_RENDER_DEBOUNCE_MS,
  RENDER_DEBOUNCE_MS,
} from './editor.store';
import { FakeRenderer, aDiagram, httpError, versionConflict } from './testing';

/** An in-memory server holding one diagram. */
class FakeApi {
  server: DiagramDto = aDiagram();
  readonly updates: UpdateDiagramDto[] = [];
  /** Set to make the next update fail. */
  failNextUpdateWith: unknown = null;
  /** Resolve this to let a held update finish. */
  private release: (() => void) | null = null;
  hold = false;

  get = vi.fn(async () => ({ ...this.server }));

  update = vi.fn(async (_id: string, body: UpdateDiagramDto) => {
    this.updates.push(body);
    if (this.hold) {
      await new Promise<void>((resolve) => (this.release = resolve));
    }
    if (this.failNextUpdateWith) {
      const error = this.failNextUpdateWith;
      this.failNextUpdateWith = null;
      throw error;
    }
    if (body.code !== undefined) {
      if (body.version !== this.server.version) {
        throw versionConflict(this.server.version);
      }
      this.server = {
        ...this.server,
        code: body.code,
        version: this.server.version + 1,
      };
    }
    const { code: _code, version: _version, ...rest } = body;
    this.server = { ...this.server, ...rest };
    return { ...this.server };
  });

  restore = vi.fn(async () => {
    this.server = { ...this.server, deletedAt: null };
    return { ...this.server };
  });

  finishHeldUpdate(): void {
    this.hold = false;
    this.release?.();
  }
}

describe('EditorStore', () => {
  let api: FakeApi;
  let renderer: FakeRenderer;
  let store: EditorStore;
  let toasts: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    api = new FakeApi();
    renderer = new FakeRenderer();
    TestBed.configureTestingModule({
      providers: [
        EditorStore,
        { provide: DiagramsApi, useValue: api },
        { provide: MermaidRenderer, useValue: renderer },
      ],
    });
    store = TestBed.inject(EditorStore);
    toasts = TestBed.inject(ToastService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  const flush = () => vi.advanceTimersByTimeAsync(0);
  const afterAutosave = () =>
    vi.advanceTimersByTimeAsync(AUTOSAVE_DEBOUNCE_MS + 10);
  const afterRenderDebounce = () =>
    vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);

  async function loaded(overrides: Partial<DiagramDto> = {}) {
    api.server = aDiagram(overrides);
    await store.load('d1');
    await flush();
  }

  describe('loading', () => {
    it('adopts the diagram, renders it and starts out saved', async () => {
      await loaded();
      expect(store.loadState()).toBe('ready');
      expect(store.code()).toBe('flowchart TD\n  A --> B\n');
      expect(store.saveState()).toBe('saved');
      expect(store.rendered()?.svg.getAttribute('data-label')).toContain(
        'A --> B',
      );
      expect(renderer.calls).toEqual([
        { code: 'flowchart TD\n  A --> B\n', theme: 'default', layout: 'elk' },
      ]);
    });

    it('reports a diagram that does not exist or is not accessible', async () => {
      api.get.mockRejectedValueOnce(httpError(404));
      await store.load('nope');
      expect(store.loadState()).toBe('missing');
    });

    it('reports a failure to reach the server separately', async () => {
      api.get.mockRejectedValueOnce(httpError(0));
      await store.load('d1');
      expect(store.loadState()).toBe('error');
    });
  });

  describe('live rendering', () => {
    it('redraws shortly after the user stops typing, not on every keystroke', async () => {
      await loaded();
      store.edit('flowchart TD\n  A --> B\n  B');
      store.edit('flowchart TD\n  A --> B\n  B --> C');
      expect(renderer.calls).toHaveLength(1); // only the initial render so far

      await afterRenderDebounce();
      expect(renderer.calls).toHaveLength(2);
      expect(renderer.calls[1].code).toBe('flowchart TD\n  A --> B\n  B --> C');
    });

    it('keeps the last good drawing on screen while the source has an error', async () => {
      await loaded();
      const good = store.rendered();
      store.edit('flowchart TD\n  A oops');
      await afterRenderDebounce();

      expect(store.renderError()).toMatchObject({
        message: 'Parse error',
        line: 2,
      });
      expect(store.rendered()).toBe(good);

      store.edit('flowchart TD\n  A --> C');
      await afterRenderDebounce();
      expect(store.renderError()).toBeNull();
      expect(store.rendered()).not.toBe(good);
    });

    it('draws one diagram at a time, and of what was asked for meanwhile only the last', async () => {
      await loaded();
      const pending: Array<(value: never) => void> = [];
      const asked: string[] = [];
      const original = renderer.outcome;
      renderer.render = (code) => {
        asked.push(code);
        return new Promise((resolve) => pending.push(resolve as never));
      };

      store.edit('flowchart TD\n  first');
      await afterRenderDebounce();
      // Mermaid is busy with "first" while two more changes come in.
      store.edit('flowchart TD\n  second');
      await afterRenderDebounce();
      store.edit('flowchart TD\n  third');
      await afterRenderDebounce();
      expect(asked).toEqual(['flowchart TD\n  first']);
      expect(store.rendering()).toBe(true);

      pending[0](original('first') as never);
      await flush();
      // "second" was out of date before its turn came: it is never drawn.
      expect(asked).toEqual(['flowchart TD\n  first', 'flowchart TD\n  third']);
      expect(store.rendering()).toBe(true);

      pending[1](original('third') as never);
      await flush();
      expect(store.rendered()?.svg.getAttribute('data-label')).toBe('third');
      expect(store.renderedCode()).toBe('flowchart TD\n  third');
      expect(store.rendering()).toBe(false);
    });

    it('serves a request that arrives just as a drawing ends', async () => {
      await loaded();
      const asked: string[] = [];
      const original = renderer.outcome;
      renderer.render = (code) => {
        asked.push(code);
        return Promise.resolve(original(code));
      };
      store.edit('flowchart TD\n  one');
      const first = store.renderNow();
      // Asked for the moment the first is done, in the same breath.
      void first.then(() => {
        store.edit('flowchart TD\n  two');
        void store.renderNow();
      });
      await flush();
      await flush();
      expect(asked).toEqual(['flowchart TD\n  one', 'flowchart TD\n  two']);
      expect(store.renderedCode()).toBe('flowchart TD\n  two');
    });

    it('waits longer before drawing a diagram that is slow to draw', async () => {
      await loaded();
      const asked: string[] = [];
      const original = renderer.outcome;
      // A large diagram: Mermaid needs a second for it.
      renderer.render = (code) => {
        asked.push(code);
        return new Promise((resolve) =>
          setTimeout(() => resolve(original(code)), 1000),
        );
      };
      store.edit('flowchart TD\n  big');
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 1010);
      expect(asked).toHaveLength(1);

      // The next change is not drawn after the usual quarter of a second…
      store.edit('flowchart TD\n  bigger');
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 200);
      expect(asked).toHaveLength(1);
      // …but once typing has paused for longer than a drawing takes.
      await vi.advanceTimersByTimeAsync(1500);
      expect(asked).toHaveLength(2);
    });

    it('never waits longer than two seconds, however slow the drawing', async () => {
      await loaded();
      const asked: string[] = [];
      const original = renderer.outcome;
      renderer.render = (code) => {
        asked.push(code);
        return new Promise((resolve) =>
          setTimeout(() => resolve(original(code)), 30_000),
        );
      };
      store.edit('flowchart TD\n  huge');
      await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 30_010);
      store.edit('flowchart TD\n  huger');
      await vi.advanceTimersByTimeAsync(MAX_RENDER_DEBOUNCE_MS + 10);
      expect(asked).toHaveLength(2);
    });
  });

  describe('autosave', () => {
    it('saves after a pause, with the version the edit was based on', async () => {
      await loaded();
      store.edit('flowchart TD\n  A --> C\n');
      expect(store.saveState()).toBe('unsaved');
      expect(api.updates).toHaveLength(0);

      await afterAutosave();
      expect(api.updates).toEqual([
        { code: 'flowchart TD\n  A --> C\n', version: 1 },
      ]);
      expect(store.saveState()).toBe('saved');
      expect(store.diagram()?.version).toBe(2);
      expect(store.lastSavedAt()).not.toBeNull();
    });

    it('bases the next save on the version the server returned', async () => {
      await loaded();
      store.edit('flowchart TD\n  one\n');
      await afterAutosave();
      store.edit('flowchart TD\n  two\n');
      await afterAutosave();
      expect(api.updates.map((update) => update.version)).toEqual([1, 2]);
      expect(store.saveState()).toBe('saved');
    });

    it('saves again when the user kept typing during a save', async () => {
      await loaded();
      api.hold = true;
      store.edit('flowchart TD\n  one\n');
      await afterAutosave();
      expect(store.saveState()).toBe('saving');

      store.edit('flowchart TD\n  one and a half\n');
      api.finishHeldUpdate();
      await flush();
      expect(store.saveState()).toBe('unsaved');

      await afterAutosave();
      expect(api.updates.map((update) => update.code)).toEqual([
        'flowchart TD\n  one\n',
        'flowchart TD\n  one and a half\n',
      ]);
      expect(store.saveState()).toBe('saved');
      expect(api.server.code).toBe('flowchart TD\n  one and a half\n');
    });

    it('does not save when the text is back to what the server has', async () => {
      await loaded();
      store.edit('flowchart TD\n  changed\n');
      store.edit('flowchart TD\n  A --> B\n');
      expect(store.saveState()).toBe('saved');
      await afterAutosave();
      expect(api.updates).toHaveLength(0);
    });

    it('saves immediately on request (Ctrl/Cmd+S)', async () => {
      await loaded();
      store.edit('flowchart TD\n  now\n');
      await store.save();
      expect(api.updates).toHaveLength(1);
      expect(store.saveState()).toBe('saved');
    });
  });

  describe('when someone else changed the diagram', () => {
    async function conflicted() {
      await loaded();
      // An agent (or another tab) saves in the meantime.
      api.server = {
        ...api.server,
        code: 'flowchart TD\n  theirs\n',
        version: 5,
      };
      store.edit('flowchart TD\n  mine\n');
      await afterAutosave();
    }

    it('stops saving and reports the conflict instead of overwriting', async () => {
      await conflicted();
      expect(store.saveState()).toBe('conflict');
      expect(store.conflictVersion()).toBe(5);
      expect(api.server.code).toBe('flowchart TD\n  theirs\n');

      // Further typing must not sneak a save past the conflict.
      store.edit('flowchart TD\n  mine, more\n');
      await afterAutosave();
      expect(store.saveState()).toBe('conflict');
      expect(api.server.code).toBe('flowchart TD\n  theirs\n');
    });

    it('can load their version, discarding the local edits', async () => {
      await conflicted();
      await store.takeTheirs();
      await flush();
      expect(store.code()).toBe('flowchart TD\n  theirs\n');
      expect(store.saveState()).toBe('saved');
      expect(store.diagram()?.version).toBe(5);
    });

    it('can knowingly overwrite with the local edits', async () => {
      await conflicted();
      await store.keepMine();
      expect(api.updates.at(-1)).toEqual({
        code: 'flowchart TD\n  mine\n',
        version: 5,
      });
      expect(api.server.code).toBe('flowchart TD\n  mine\n');
      expect(store.saveState()).toBe('saved');
    });
  });

  describe('when the save cannot be completed', () => {
    it('goes offline and retries by itself', async () => {
      await loaded();
      api.failNextUpdateWith = httpError(0);
      store.edit('flowchart TD\n  offline edit\n');
      await afterAutosave();
      expect(store.saveState()).toBe('offline');

      await vi.advanceTimersByTimeAsync(5100);
      expect(store.saveState()).toBe('saved');
      expect(api.server.code).toBe('flowchart TD\n  offline edit\n');
    });

    it('reports other failures and lets the user retry', async () => {
      await loaded();
      const error = vi.spyOn(toasts, 'error');
      api.failNextUpdateWith = httpError(500, {
        statusCode: 500,
        code: 'internal_error',
        message: 'Something went wrong on our side',
      });
      store.edit('flowchart TD\n  x\n');
      await afterAutosave();
      expect(store.saveState()).toBe('error');
      expect(error).toHaveBeenCalledWith('Something went wrong on our side');

      store.retrySave();
      await flush();
      expect(store.saveState()).toBe('saved');
    });
  });

  describe('permissions', () => {
    it('never edits or saves for a viewer', async () => {
      await loaded({ role: 'viewer' });
      expect(store.canEdit()).toBe(false);
      store.edit('flowchart TD\n  sneaky\n');
      await afterAutosave();
      expect(store.code()).toBe('flowchart TD\n  A --> B\n');
      expect(api.updates).toHaveLength(0);
    });

    it('never edits a diagram that is in the trash, until it is restored', async () => {
      await loaded({ deletedAt: '2026-02-01T00:00:00.000Z' });
      expect(store.canEdit()).toBe(false);
      await store.restore();
      expect(store.canEdit()).toBe(true);
    });
  });

  describe('title, theme, layout and direction', () => {
    it('renames optimistically and rolls back if the server refuses', async () => {
      await loaded();
      await store.rename('  Order flow  ');
      expect(store.diagram()?.title).toBe('Order flow');
      expect(api.updates.at(-1)).toEqual({ title: 'Order flow' });

      api.failNextUpdateWith = httpError(500);
      await store.rename('Broken');
      expect(store.diagram()?.title).toBe('Order flow');
    });

    it('ignores an empty or unchanged title', async () => {
      await loaded();
      await store.rename('   ');
      await store.rename('Checkout flow');
      expect(api.updates).toHaveLength(0);
    });

    it('redraws at once with the new theme and layout', async () => {
      await loaded();
      await store.setTheme('blueprint');
      await store.setLayout('dagre');
      await flush();
      expect(renderer.calls.at(-1)).toMatchObject({
        theme: 'blueprint',
        layout: 'dagre',
      });
      expect(store.theme().dark).toBe(true);
      expect(api.updates).toEqual([
        { theme: 'blueprint' },
        { layout: 'dagre' },
      ]);
    });

    it('restores the previous theme if it could not be saved', async () => {
      await loaded();
      api.failNextUpdateWith = httpError(500);
      await store.setTheme('forest');
      await flush();
      expect(store.diagram()?.theme).toBe('default');
    });

    it('changes the direction of a flowchart by rewriting its header', async () => {
      await loaded();
      expect(store.direction()).toBe('TB');
      store.setDirection('LR');
      expect(store.code()).toBe('flowchart LR\n  A --> B\n');
      expect(store.direction()).toBe('LR');
      expect(store.saveState()).toBe('unsaved');
    });

    it('offers no direction for other diagram types', async () => {
      await loaded({ code: 'sequenceDiagram\n  A->>B: hi\n' });
      expect(store.direction()).toBeNull();
      expect(store.kind()).toBe('sequence');
    });
  });

  it('saves pending edits when the editor is closed', async () => {
    await loaded();
    store.edit('flowchart TD\n  last words\n');
    TestBed.resetTestingModule(); // destroys the store
    await flush();
    expect(api.server.code).toBe('flowchart TD\n  last words\n');
  });
});
