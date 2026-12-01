import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  DiagramDto,
  DiagramVersionDto,
  DiagramVersionSummaryDto,
} from '@freagram/shared';
import { DiagramsApi } from '../../core/api/diagrams.api';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { ToastService } from '../../core/ui/toast';
import { EditorStore } from './editor.store';
import { HistoryStore } from './history.store';
import { FakeRenderer, aDiagram, httpError } from './testing';

const CODE = (n: number) => `flowchart TD\n  v${n} --> done\n`;

function entry(version: number, isCurrent = false): DiagramVersionSummaryDto {
  return {
    id: `ver-${version}`,
    diagramId: 'd1',
    version,
    title: 'Checkout flow',
    reason: version === 1 ? 'create' : 'edit',
    via: 'web',
    authorName: 'Ada Lovelace',
    authorUserId: 'u1',
    sizeBytes: 30,
    createdAt: `2026-01-0${version}T10:00:00.000Z`,
    isCurrent,
  };
}

/** A server with three versions; version 3 is the current one. */
class FakeApi {
  diagram: DiagramDto = aDiagram({ code: CODE(3), version: 3 });
  entries = [entry(3, true), entry(2), entry(1)];
  readonly updates: unknown[] = [];
  failList = false;

  get = vi.fn(async () => ({ ...this.diagram }));
  update = vi.fn(async (_id: string, body: { code?: string }) => {
    this.updates.push(body);
    if (body.code !== undefined) {
      this.diagram = {
        ...this.diagram,
        code: body.code,
        version: this.diagram.version + 1,
      };
      this.entries = [
        {
          ...entry(this.diagram.version, true),
          id: `ver-${this.diagram.version}`,
        },
        ...this.entries.map((item) => ({ ...item, isCurrent: false })),
      ];
    }
    return { ...this.diagram };
  });
  listVersions = vi.fn(async (_id: string, page: number, pageSize: number) => {
    if (this.failList) throw httpError(500);
    const start = (page - 1) * pageSize;
    return {
      items: this.entries.slice(start, start + pageSize),
      total: this.entries.length,
      page,
      pageSize,
    };
  });
  getVersion = vi.fn(
    async (_id: string, versionId: string): Promise<DiagramVersionDto> => {
      const found = this.entries.find((item) => item.id === versionId);
      if (!found) throw httpError(404);
      return { ...found, code: CODE(found.version) };
    },
  );
  restoreVersion = vi.fn(async (_id: string, versionId: string) => {
    const found = this.entries.find((item) => item.id === versionId);
    if (!found) throw httpError(404);
    const version = this.diagram.version + 1;
    this.diagram = { ...this.diagram, code: CODE(found.version), version };
    this.entries = [
      { ...entry(version, true), id: `ver-${version}`, reason: 'restore' },
      ...this.entries.map((item) => ({ ...item, isCurrent: false })),
    ];
    return { ...this.diagram };
  });
}

describe('HistoryStore', () => {
  let api: FakeApi;
  let editor: EditorStore;
  let history: HistoryStore;
  let renderer: FakeRenderer;

  beforeEach(async () => {
    api = new FakeApi();
    renderer = new FakeRenderer();
    TestBed.configureTestingModule({
      providers: [
        EditorStore,
        HistoryStore,
        { provide: DiagramsApi, useValue: api },
        { provide: MermaidRenderer, useValue: renderer },
      ],
    });
    editor = TestBed.inject(EditorStore);
    history = TestBed.inject(HistoryStore);
    await editor.load('d1');
  });

  const settle = () => new Promise((resolve) => setTimeout(resolve));

  it('lists the versions, newest first, when opened', async () => {
    await history.show();
    expect(history.open()).toBe(true);
    expect(history.status()).toBe('ready');
    expect(history.items().map((item) => item.version)).toEqual([3, 2, 1]);
    expect(history.hasMore()).toBe(false);
  });

  it('saves pending edits first, so the list is complete', async () => {
    editor.edit(CODE(4));
    await history.show();
    expect(api.updates).toEqual([{ code: CODE(4), version: 3 }]);
    expect(history.items()[0]).toMatchObject({ version: 4, isCurrent: true });
  });

  it('loads older versions page by page', async () => {
    api.entries = Array.from({ length: 45 }, (_, index) =>
      entry(45 - index, index === 0),
    );
    await history.show();
    expect(history.items()).toHaveLength(30);
    expect(history.hasMore()).toBe(true);
    await history.loadMore();
    expect(history.items()).toHaveLength(45);
    expect(history.hasMore()).toBe(false);
  });

  it('previews a past version without changing anything', async () => {
    await history.show();
    await history.preview(history.items()[2]);
    await settle();

    expect(editor.preview()?.version).toBe(1);
    expect(history.previewedId()).toBe('ver-1');
    // The editor and the canvas show the old source, read-only…
    expect(editor.shownCode()).toBe(CODE(1));
    expect(editor.editable()).toBe(false);
    expect(renderer.calls.at(-1)?.code).toBe(CODE(1));
    // …while the real source is untouched and nothing was saved.
    expect(editor.code()).toBe(CODE(3));
    editor.edit('flowchart TD\n  typed during preview\n');
    expect(editor.code()).toBe(CODE(3));
    expect(api.updates).toEqual([]);
  });

  it('goes back to the live diagram', async () => {
    await history.show();
    await history.preview(history.items()[1]);
    history.exitPreview();
    await settle();
    expect(editor.preview()).toBeNull();
    expect(editor.shownCode()).toBe(CODE(3));
    expect(editor.editable()).toBe(true);
    expect(renderer.calls.at(-1)?.code).toBe(CODE(3));
  });

  it('treats the current entry as "no preview"', async () => {
    await history.show();
    await history.preview(history.items()[1]);
    await history.preview(history.items()[0]);
    expect(editor.preview()).toBeNull();
    expect(api.getVersion).toHaveBeenCalledTimes(1);
  });

  it('restores the previewed version as a new entry on top', async () => {
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await history.show();
    await history.preview(history.items()[2]);
    await history.restore();

    expect(api.restoreVersion).toHaveBeenCalledWith('d1', 'ver-1');
    expect(editor.code()).toBe(CODE(1));
    expect(editor.diagram()?.version).toBe(4);
    expect(editor.preview()).toBeNull();
    expect(editor.saveState()).toBe('saved');
    expect(success).toHaveBeenCalledWith('Version restored');
    expect(history.items().map((item) => [item.version, item.reason])).toEqual([
      [4, 'restore'],
      [3, 'edit'],
      [2, 'edit'],
      [1, 'create'],
    ]);
  });

  it('keeps the list in step with saves made while the panel is open', async () => {
    await history.show();
    const statuses: string[] = [];
    const watch = TestBed.runInInjectionContext(() =>
      effect(() => statuses.push(history.status())),
    );

    editor.edit(CODE(4));
    await editor.save();
    TestBed.tick();
    await settle();
    TestBed.tick();

    expect(history.items().map((item) => item.version)).toEqual([4, 3, 2, 1]);
    expect(history.items().filter((item) => item.isCurrent)).toHaveLength(1);
    // Quietly: the list never blinked back to a spinner.
    expect(statuses).toEqual(['ready']);
    watch.destroy();
  });

  it('keeps older pages on screen when the top of the list is refreshed', async () => {
    api.diagram = aDiagram({ code: CODE(45), version: 45 });
    api.entries = Array.from({ length: 45 }, (_, index) =>
      entry(45 - index, index === 0),
    );
    await editor.load('d1');
    await history.show();
    await history.loadMore();
    expect(history.items()).toHaveLength(45);

    editor.edit(CODE(46));
    await editor.save();
    TestBed.tick();
    await settle();

    const versions = history.items().map((item) => item.version);
    expect(versions).toHaveLength(46);
    expect(versions[0]).toBe(46);
    expect(new Set(versions).size).toBe(46);
    expect(history.items().filter((item) => item.isCurrent)).toHaveLength(1);
    expect(history.hasMore()).toBe(false);
  });

  it('does not fetch anything while the panel is closed', async () => {
    editor.edit(CODE(4));
    await editor.save();
    TestBed.tick();
    await settle();
    expect(api.listVersions).not.toHaveBeenCalled();
  });

  it('leaves the preview when the panel is closed', async () => {
    await history.show();
    await history.preview(history.items()[1]);
    history.close();
    expect(history.open()).toBe(false);
    expect(editor.preview()).toBeNull();
  });

  it('reports a failure to load and can retry', async () => {
    api.failList = true;
    await history.show();
    expect(history.status()).toBe('error');
    api.failList = false;
    await history.reload();
    expect(history.status()).toBe('ready');
  });

  it('reports a version that can no longer be opened', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await history.show();
    api.getVersion.mockRejectedValueOnce(httpError(404));
    await history.preview(history.items()[1]);
    expect(editor.preview()).toBeNull();
    expect(error).toHaveBeenCalled();
    expect(history.opening()).toBeNull();
  });
});
