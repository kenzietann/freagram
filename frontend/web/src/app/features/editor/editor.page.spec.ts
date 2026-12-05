import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { EditorView } from '@codemirror/view';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramDto, DiagramVersionSummaryDto } from '@freagram/shared';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { ToastService } from '../../core/ui/toast';
import { EditorPage } from './editor.page';
import { ShareDialogService } from '../share/share-dialog';
import { ExportDialogService } from './export-dialog';
import { FakeRenderer, aDiagram, noComments } from './testing';
import { ThemeService } from '../../core/theme/theme.service';

/** jsdom has no layout engine; CodeMirror and the canvas both need one. */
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
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {
        /* no layout in jsdom */
      }
      unobserve(): void {
        /* no layout in jsdom */
      }
      disconnect(): void {
        /* no layout in jsdom */
      }
    },
  );
}

describe('EditorPage', () => {
  let fixture: ComponentFixture<EditorPage>;
  let backend: HttpTestingController;
  let renderer: FakeRenderer;
  let element: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const editorView = () => {
    const dom = element.querySelector<HTMLElement>('.cm-editor');
    const view = dom && EditorView.findFromDOM(dom);
    if (!view) throw new Error('code editor not mounted');
    return view;
  };
  const type = async (code: string) => {
    const view = editorView();
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: code },
    });
    await settle();
  };
  const pressSave = () =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 's',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  const pressed = (label: string) =>
    [...element.querySelectorAll(`[aria-label="${label}"] button`)]
      .filter((button) => button.getAttribute('aria-pressed') === 'true')
      .map(
        (button) =>
          button.textContent?.trim() || button.getAttribute('aria-label'),
      );
  const saveStatus = () =>
    element.querySelector('fg-save-status')?.textContent?.trim();

  /** Opens the page; `respond` decides how the diagram request is answered. */
  async function open(
    diagram: DiagramDto | null = aDiagram(),
    respond?: (request: ReturnType<HttpTestingController['expectOne']>) => void,
  ) {
    installLayoutStubs();
    localStorage.clear();
    renderer = new FakeRenderer();
    await TestBed.configureTestingModule({
      imports: [EditorPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        noComments(),
        { provide: MermaidRenderer, useValue: renderer },
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EditorPage);
    fixture.componentRef.setInput('id', 'd1');
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    const request = backend.expectOne('/api/v1/diagrams/d1');
    if (respond) respond(request);
    else request.flush(diagram);
    await settle();
    // The renderer answers on a later microtask.
    await settle();
  }

  afterEach(() => {
    backend.verify();
    vi.unstubAllGlobals();
  });

  it('shows the diagram: title, source, drawing and that it is saved', async () => {
    await open();
    expect(element.querySelector<HTMLInputElement>('.title')?.value).toBe(
      'Checkout flow',
    );
    expect(editorView().state.doc.toString()).toBe('flowchart TD\n  A --> B\n');
    expect(
      element.querySelector('fg-diagram-canvas .surface svg'),
    ).not.toBeNull();
    expect(saveStatus()).toBe('Saved');
    expect(element.querySelector('.code__kind')?.textContent).toContain(
      'Flowchart',
    );
    expect(document.title).toBe('Checkout flow — Freagram');
  });

  it('switches the whole app between light and dark from its own bar', async () => {
    await open();
    const root = document.documentElement;
    const toggle = () =>
      element.querySelector<HTMLButtonElement>(
        '[aria-label^="Switch to the"]',
      ) as HTMLButtonElement;
    const before = root.getAttribute('data-theme');
    const other = before === 'dark' ? 'light' : 'dark';
    // The button says where it leads, not where one is.
    expect(toggle().getAttribute('aria-label')).toBe(
      `Switch to the ${other} theme`,
    );
    toggle().click();
    await settle();
    expect(root.getAttribute('data-theme')).toBe(other);
    expect(localStorage.getItem('freagram.theme')).toBe(other);
    expect(toggle().getAttribute('aria-label')).toBe(
      `Switch to the ${before} theme`,
    );
    toggle().click();
    await settle();
    expect(root.getAttribute('data-theme')).toBe(before);
  });

  it('reflects the layout, theme and direction in the toolbar', async () => {
    await open(
      aDiagram({
        layout: 'dagre',
        theme: 'forest',
        code: 'flowchart LR\n  A --> B\n',
      }),
    );
    expect(pressed('Layout engine')).toEqual(['Dagre']);
    expect(pressed('Flow direction')).toEqual(['Left to right']);
    expect(
      element.querySelector('[aria-label="Diagram theme: Forest"]')
        ?.textContent,
    ).toContain('Forest');
  });

  it('offers a direction only for flowcharts', async () => {
    await open(
      aDiagram({ kind: 'sequence', code: 'sequenceDiagram\n  A->>B: hi\n' }),
    );
    expect(element.querySelector('[aria-label="Flow direction"]')).toBeNull();
    expect(element.querySelector('.code__kind')?.textContent).toContain(
      'Sequence diagram',
    );
  });

  it('offers a layout engine only where there is a choice', async () => {
    // A sequence diagram is a timeline: Dagre and ELK do not apply.
    await open(
      aDiagram({ kind: 'sequence', code: 'sequenceDiagram\n  A->>B: hi\n' }),
    );
    expect(element.querySelector('[aria-label="Layout engine"]')).toBeNull();

    // Typing a flowchart instead brings the choice back.
    await type('flowchart TD\n  A --> B\n');
    expect(
      element.querySelector('[aria-label="Layout engine"]'),
    ).not.toBeNull();
  });

  it('rewrites the header when the direction is changed and saves it', async () => {
    await open();
    element
      .querySelector<HTMLButtonElement>('button[aria-label="Left to right"]')
      ?.click();
    await settle();
    expect(editorView().state.doc.toString()).toBe('flowchart LR\n  A --> B\n');
    expect(saveStatus()).toBe('Unsaved changes');

    pressSave();
    const save = backend.expectOne('/api/v1/diagrams/d1');
    expect(save.request.method).toBe('PATCH');
    // An explicit save is also a checkpoint in the version history.
    expect(save.request.body).toEqual({
      code: 'flowchart LR\n  A --> B\n',
      version: 1,
      checkpoint: true,
    });
    save.flush(aDiagram({ code: 'flowchart LR\n  A --> B\n', version: 2 }));
    await settle();
    expect(saveStatus()).toBe('Saved');
  });

  it('switches the layout engine straight away', async () => {
    await open();
    [
      ...element.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Layout engine"] button',
      ),
    ]
      .find((button) => button.textContent?.includes('Dagre'))
      ?.click();
    await settle();
    expect(pressed('Layout engine')).toEqual(['Dagre']);
    expect(renderer.calls.at(-1)).toMatchObject({ layout: 'dagre' });
    const request = backend.expectOne('/api/v1/diagrams/d1');
    expect(request.request.body).toEqual({ layout: 'dagre' });
    request.flush(aDiagram({ layout: 'dagre' }));
  });

  it('renames the diagram from the title field', async () => {
    await open();
    const title = element.querySelector<HTMLInputElement>(
      '.title',
    ) as HTMLInputElement;
    title.value = 'Order flow';
    title.dispatchEvent(new Event('input'));
    title.dispatchEvent(new Event('blur'));
    await settle();
    const request = backend.expectOne('/api/v1/diagrams/d1');
    expect(request.request.body).toEqual({ title: 'Order flow' });
    request.flush(aDiagram({ title: 'Order flow' }));
    await settle();
    expect(document.title).toBe('Order flow — Freagram');
  });

  it('puts an empty title back instead of saving it', async () => {
    await open();
    const title = element.querySelector<HTMLInputElement>(
      '.title',
    ) as HTMLInputElement;
    title.value = '   ';
    title.dispatchEvent(new Event('input'));
    title.dispatchEvent(new Event('blur'));
    await settle();
    backend.expectNone('/api/v1/diagrams/d1');
    expect(title.value).toBe('Checkout flow');
  });

  it('points at a syntax error and keeps the last drawing', async () => {
    vi.useFakeTimers();
    try {
      await open();
      const drawing = element.querySelector('fg-diagram-canvas .surface svg');
      await type('flowchart TD\n  A oops B\n');
      await vi.advanceTimersByTimeAsync(300);
      await settle();

      const problem = element.querySelector('.problem');
      expect(problem?.textContent).toContain('Line 2');
      expect(problem?.textContent).toContain('Parse error');
      expect(problem?.getAttribute('role')).toBe('status');
      // Still the drawing from before the mistake, shown as out of date.
      expect(element.querySelector('fg-diagram-canvas .surface svg')).toBe(
        drawing,
      );
      expect(
        element
          .querySelector('fg-diagram-canvas .content')
          ?.classList.contains('is-stale'),
      ).toBe(true);

      element.querySelector<HTMLButtonElement>('.problem__toggle')?.click();
      await settle();
      expect(element.querySelector('.problem__detail')?.textContent).toContain(
        'Expecting NEWLINE',
      );

      await type('flowchart TD\n  A --> B\n');
      await vi.advanceTimersByTimeAsync(300);
      await settle();
      expect(element.querySelector('.problem')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('explains a conflict and lets the user choose', async () => {
    await open();
    await type('flowchart TD\n  mine\n');
    pressSave();
    backend.expectOne('/api/v1/diagrams/d1').flush(
      {
        statusCode: 409,
        code: 'version_conflict',
        message: 'changed',
        currentVersion: 4,
      },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();

    const banner = element.querySelector('.banner--danger');
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(banner?.textContent).toContain('changed somewhere else');
    expect(saveStatus()).toBe('Changed elsewhere');

    [...(banner?.querySelectorAll('button') ?? [])]
      .find((button) => button.textContent?.includes('Load their version'))
      ?.click();
    backend
      .expectOne('/api/v1/diagrams/d1')
      .flush(aDiagram({ code: 'flowchart TD\n  theirs\n', version: 4 }));
    await settle();
    expect(editorView().state.doc.toString()).toBe('flowchart TD\n  theirs\n');
    expect(element.querySelector('.banner--danger')).toBeNull();
    expect(saveStatus()).toBe('Saved');
  });

  it('is read-only for a diagram in the trash and offers to restore it', async () => {
    await open(aDiagram({ deletedAt: '2026-02-01T00:00:00.000Z' }));
    expect(editorView().state.readOnly).toBe(true);
    expect(element.querySelector<HTMLInputElement>('.title')?.readOnly).toBe(
      true,
    );
    expect(saveStatus()).toBe('View only');
    expect(element.querySelector('.banner')?.textContent).toContain(
      'in the trash',
    );
    expect(
      element.querySelector<HTMLButtonElement>(
        '[aria-label="Layout engine"] button',
      )?.disabled,
    ).toBe(true);
  });

  it('is read-only for a viewer', async () => {
    await open(aDiagram({ role: 'viewer' }));
    expect(editorView().state.readOnly).toBe(true);
    expect(saveStatus()).toBe('View only');
    expect(element.querySelector('.banner')).toBeNull();
  });

  it('is read-only for somebody who may comment, and says they may', async () => {
    await open(aDiagram({ role: 'commenter' }));
    expect(editorView().state.readOnly).toBe(true);
    expect(saveStatus()).toBe('Can comment');
  });

  it('says so when the diagram does not exist or is not accessible', async () => {
    await open(null, (request) =>
      request.flush(
        {
          statusCode: 404,
          code: 'diagram_not_found',
          message: 'Diagram not found',
        },
        { status: 404, statusText: 'Not Found' },
      ),
    );
    expect(element.querySelector('.state h1')?.textContent).toContain(
      'Diagram not found',
    );
    expect(element.querySelector('fg-code-editor')).toBeNull();
  });

  it('offers a retry when the diagram cannot be loaded', async () => {
    await open(null, (request) => request.error(new ProgressEvent('error')));
    expect(element.querySelector('.state h1')?.textContent).toContain(
      'Could not load',
    );
    element.querySelector<HTMLButtonElement>('.state button')?.click();
    backend.expectOne('/api/v1/diagrams/d1').flush(aDiagram());
    await settle();
    expect(element.querySelector('fg-code-editor')).not.toBeNull();
  });

  it('hides and shows the code panel and remembers the choice', async () => {
    await open();
    const panel = () =>
      element.querySelector<HTMLElement>('.code') as HTMLElement;
    expect(panel().hidden).toBe(false);

    element
      .querySelector<HTMLButtonElement>('button[aria-label="Hide code panel"]')
      ?.click();
    await settle();
    expect(panel().hidden).toBe(true);
    expect(localStorage.getItem('freagram.editor.codeCollapsed')).toBe('true');

    element.querySelector<HTMLButtonElement>('.stage__show-code')?.click();
    await settle();
    expect(panel().hidden).toBe(false);

    // Ctrl/Cmd + \ does the same from anywhere on the page.
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: '\\',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
    expect(panel().hidden).toBe(true);
  });

  it('resizes the code panel from the keyboard', async () => {
    await open();
    const splitter = element.querySelector<HTMLElement>(
      '.splitter',
    ) as HTMLElement;
    // jsdom reports every element as 0 px wide; pretend the window is 1200.
    Object.defineProperty(element.querySelector('.workspace'), 'clientWidth', {
      value: 1200,
    });
    expect(splitter.getAttribute('role')).toBe('separator');
    expect(splitter.getAttribute('aria-valuenow')).toBe('460');
    splitter.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    await settle();
    expect(splitter.getAttribute('aria-valuenow')).toBe('484');
    expect(localStorage.getItem('freagram.editor.codeWidth')).toBe('484');
    splitter.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    await settle();
    expect(splitter.getAttribute('aria-valuenow')).toBe('260');
    // The canvas always keeps at least 320 px.
    splitter.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true }),
    );
    await settle();
    expect(splitter.getAttribute('aria-valuenow')).toBe('880');
    expect(splitter.getAttribute('aria-valuemax')).toBe('880');
  });

  it('warns before the tab is closed with unsaved edits', async () => {
    await open();
    const quiet = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(quiet);
    expect(quiet.defaultPrevented).toBe(false);

    await type('flowchart TD\n  unsaved\n');
    const warned = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(warned);
    expect(warned.defaultPrevented).toBe(true);

    // Let the pending edit be saved so the test leaves nothing behind.
    pressSave();
    backend
      .expectOne('/api/v1/diagrams/d1')
      .flush(aDiagram({ code: 'flowchart TD\n  unsaved\n', version: 2 }));
    await settle();
  });

  // --- Version history ---------------------------------------------------------------
  const OLD_CODE = 'flowchart TD\n  old --> older\n';
  const versionEntry = (
    version: number,
    overrides: Partial<DiagramVersionSummaryDto> = {},
  ): DiagramVersionSummaryDto => ({
    id: `v${version}`,
    diagramId: 'd1',
    version,
    title: 'Checkout flow',
    reason: version === 1 ? 'create' : 'edit',
    via: 'web',
    authorName: 'Ada Lovelace',
    authorUserId: 'u1',
    sizeBytes: 24,
    createdAt: `2026-01-0${version}T10:00:00.000Z`,
    isCurrent: false,
    ...overrides,
  });
  const historyButton = () =>
    element.querySelector<HTMLButtonElement>('[aria-label="Version history"]');
  const entryButtons = () => [
    ...element.querySelectorAll<HTMLButtonElement>('fg-history-panel .entry'),
  ];
  const previewBanner = () => element.querySelector('.banner--info');
  const bannerButton = (label: string) =>
    [...(previewBanner()?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === label,
    );

  async function openHistory(entries: DiagramVersionSummaryDto[]) {
    historyButton()?.click();
    await settle();
    backend
      .expectOne((request) => request.url === '/api/v1/diagrams/d1/versions')
      .flush({ items: entries, total: entries.length, page: 1, pageSize: 30 });
    await settle();
  }

  async function preview(index: number, code = OLD_CODE) {
    const entry = entryButtons()[index];
    entry.click();
    await settle();
    const id = `v${3 - index}`;
    backend
      .expectOne(`/api/v1/diagrams/d1/versions/${id}`)
      .flush({ ...versionEntry(3 - index), code });
    await settle();
    await settle();
  }

  const threeVersions = () => [
    versionEntry(3, { isCurrent: true }),
    versionEntry(2, { via: 'mcp', authorName: 'Release bot (API)' }),
    versionEntry(1),
  ];

  it('lists the versions in a side panel, newest first', async () => {
    await open(aDiagram({ version: 3 }));
    expect(historyButton()?.getAttribute('aria-pressed')).toBe('false');
    expect(element.querySelector('fg-history-panel')).toBeNull();

    await openHistory(threeVersions());
    expect(historyButton()?.getAttribute('aria-pressed')).toBe('true');
    const entries = entryButtons();
    expect(entries).toHaveLength(3);
    expect(entries[0].textContent).toContain('Current');
    expect(entries[0].getAttribute('aria-current')).toBe('true');
    expect(entries[1].textContent).toContain('Release bot (API)');
    expect(entries[1].textContent).toContain('Edited');
    expect(entries[2].textContent).toContain('Created');

    historyButton()?.click();
    await settle();
    expect(element.querySelector('fg-history-panel')).toBeNull();
  });

  it('previews a version read-only and goes back to the current one', async () => {
    await open(aDiagram({ version: 3 }));
    await openHistory(threeVersions());
    await preview(2);

    expect(previewBanner()?.textContent).toContain('by Ada Lovelace');
    expect(previewBanner()?.textContent).toContain(
      'Nothing has been changed yet',
    );
    expect(editorView().state.doc.toString()).toBe(OLD_CODE);
    expect(editorView().state.readOnly).toBe(true);
    expect(renderer.calls.at(-1)?.code).toBe(OLD_CODE);
    expect(entryButtons()[2].getAttribute('aria-current')).toBe('true');
    expect(entryButtons()[0].getAttribute('aria-current')).toBeNull();
    // The toolbar would change the real diagram, so it is locked meanwhile.
    expect(
      element.querySelector<HTMLButtonElement>(
        '[aria-label="Layout engine"] button',
      )?.disabled,
    ).toBe(true);

    bannerButton('Back to current')?.click();
    await settle();
    await settle();
    expect(previewBanner()).toBeNull();
    expect(editorView().state.doc.toString()).toBe('flowchart TD\n  A --> B\n');
    expect(editorView().state.readOnly).toBe(false);
    expect(saveStatus()).toBe('Saved');
  });

  it('restores the previewed version', async () => {
    await open(aDiagram({ version: 3 }));
    await openHistory(threeVersions());
    await preview(2);

    bannerButton('Restore this version')?.click();
    await settle();
    const restore = backend.expectOne(
      '/api/v1/diagrams/d1/versions/v1/restore',
    );
    expect(restore.request.method).toBe('POST');
    restore.flush(aDiagram({ code: OLD_CODE, version: 4 }));
    await settle();
    backend
      .expectOne((request) => request.url === '/api/v1/diagrams/d1/versions')
      .flush({
        items: [
          versionEntry(4, { isCurrent: true, reason: 'restore' }),
          ...threeVersions().map((entry) => ({ ...entry, isCurrent: false })),
        ],
        total: 4,
        page: 1,
        pageSize: 30,
      });
    await settle();
    await settle();

    expect(previewBanner()).toBeNull();
    expect(editorView().state.doc.toString()).toBe(OLD_CODE);
    expect(editorView().state.readOnly).toBe(false);
    expect(saveStatus()).toBe('Saved');
    expect(entryButtons()).toHaveLength(4);
    expect(entryButtons()[0].textContent).toContain('Restored');

    // The next save builds on the restored version.
    await type('flowchart TD\n  next\n');
    pressSave();
    const save = backend.expectOne('/api/v1/diagrams/d1');
    expect(save.request.body).toMatchObject({ version: 4 });
    save.flush(aDiagram({ code: 'flowchart TD\n  next\n', version: 5 }));
    await settle();
    backend
      .expectOne((request) => request.url === '/api/v1/diagrams/d1/versions')
      .flush({ items: [], total: 0, page: 1, pageSize: 30 });
    await settle();
  });

  it('keeps the history from viewers', async () => {
    await open(aDiagram({ role: 'viewer' }));
    expect(historyButton()).toBeNull();
  });

  it('shows a failure to load the history with a way to retry', async () => {
    await open();
    historyButton()?.click();
    await settle();
    backend
      .expectOne((request) => request.url === '/api/v1/diagrams/d1/versions')
      .flush(null, { status: 500, statusText: 'Server Error' });
    await settle();
    const alert = element.querySelector('fg-history-panel [role="alert"]');
    expect(alert?.textContent).toContain('Could not load the history');

    alert?.querySelector('button')?.click();
    await settle();
    backend
      .expectOne((request) => request.url === '/api/v1/diagrams/d1/versions')
      .flush({
        items: [versionEntry(1, { isCurrent: true })],
        total: 1,
        page: 1,
        pageSize: 30,
      });
    await settle();
    expect(entryButtons()).toHaveLength(1);
  });

  // --- Sharing -----------------------------------------------------------------------
  const shareButton = () =>
    element.querySelector<HTMLButtonElement>('[aria-label="Share"]');

  it('lets the owner open the share dialog', async () => {
    await open();
    const opened = vi
      .spyOn(TestBed.inject(ShareDialogService), 'open')
      .mockImplementation(() => undefined);
    expect(element.querySelector('.shared-by')).toBeNull();
    expect(element.querySelector('.bar__home')?.getAttribute('href')).toBe('/');

    shareButton()?.click();
    await settle();
    expect(opened).toHaveBeenCalledWith({
      diagramId: 'd1',
      title: 'Checkout flow',
    });
  });

  it.each(['editor', 'viewer'] as const)(
    'shows a %s whose diagram it is instead of a Share button',
    async (role) => {
      await open(aDiagram({ role, ownerId: 'u2', ownerName: 'Grace Hopper' }));
      expect(shareButton()).toBeNull();
      expect(element.querySelector('.shared-by')?.textContent).toContain(
        'Shared by Grace Hopper',
      );
      // "Back" leads to where they found it.
      expect(element.querySelector('.bar__home')?.getAttribute('href')).toBe(
        '/shared',
      );
    },
  );

  it('does not offer to share a diagram that is in the trash', async () => {
    await open(aDiagram({ deletedAt: '2026-02-01T00:00:00.000Z' }));
    expect(shareButton()).toBeNull();
  });

  // --- Export ------------------------------------------------------------------------
  const exportButton = () =>
    [
      ...element.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Diagram actions"] button',
      ),
    ].find((button) => button.textContent?.includes('Export'));
  const menuItem = (label: string) =>
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.cdk-overlay-container [role="menuitem"]',
      ),
    ].find((item) => item.textContent?.trim() === label);

  it('opens the export dialog for what is on the canvas', async () => {
    await open(aDiagram({ theme: 'blueprint', layout: 'dagre' }));
    // What is exported is what is shown: a dark theme, on a dark page.
    TestBed.inject(ThemeService).preference.set('dark');
    const opened = vi
      .spyOn(TestBed.inject(ExportDialogService), 'open')
      .mockImplementation(() => undefined);

    exportButton()?.click();
    await settle();
    expect(
      ['SVG…', 'PNG…', 'PDF…', 'Copy Mermaid code'].map(
        (label) => menuItem(label) !== undefined,
      ),
    ).toEqual([true, true, true, true]);
    menuItem('PDF…')?.click();
    await settle();

    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened.mock.calls[0][0]).toMatchObject({
      title: 'Checkout flow',
      code: 'flowchart TD\n  A --> B\n',
      style: { theme: 'blueprint', layout: 'dagre' },
      format: 'pdf',
    });
    expect(opened.mock.calls[0][0].rendered.svg).toBeInstanceOf(SVGSVGElement);
  });

  it('cannot export before anything has been drawn', async () => {
    renderer = new FakeRenderer();
    await open(aDiagram({ code: 'flowchart TD\n  oops\n' }));
    expect(exportButton()?.disabled).toBe(true);
  });

  it('copies the Mermaid source', async () => {
    await open();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');

    exportButton()?.click();
    await settle();
    menuItem('Copy Mermaid code')?.click();
    await settle();

    expect(writeText).toHaveBeenCalledWith('flowchart TD\n  A --> B\n');
    expect(success).toHaveBeenCalledWith('Mermaid code copied');
  });

  it('says so when the clipboard is not available', async () => {
    await open();
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    const failure = vi.spyOn(TestBed.inject(ToastService), 'error');

    exportButton()?.click();
    await settle();
    menuItem('Copy Mermaid code')?.click();
    await settle();
    expect(failure).toHaveBeenCalledTimes(1);
  });
});
