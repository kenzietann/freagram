import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  type TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramSummaryDto, FolderDto, Paginated } from '@freagram/shared';
import { ToastService } from '../../core/ui/toast';
import { DashboardPage, type DashboardViewKind } from './dashboard.page';

function diagram(
  overrides: Partial<DiagramSummaryDto> = {},
): DiagramSummaryDto {
  return {
    id: 'd1',
    title: 'Checkout flow',
    kind: 'flowchart',
    theme: 'default',
    layout: 'dagre',
    folderId: null,
    isFavorite: false,
    version: 1,
    excerpt: 'flowchart TD\n  A --> B',
    sizeBytes: 24,
    parts: 0,
    ownerId: 'u1',
    ownerName: 'Ada Lovelace',
    role: 'owner',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    deletedAt: null,
    ...overrides,
  };
}

function page(
  items: DiagramSummaryDto[],
  total = items.length,
): Paginated<DiagramSummaryDto> {
  return { items, total, page: 1, pageSize: 60 };
}

const work: FolderDto = {
  id: 'f1',
  name: 'Work',
  parentId: null,
  diagramCount: 2,
  createdAt: '2026-01-01T00:00:00.000Z',
};
const specs: FolderDto = {
  ...work,
  id: 'f2',
  name: 'Specs',
  parentId: 'f1',
  diagramCount: 0,
};

describe('DashboardPage', () => {
  let fixture: ComponentFixture<DashboardPage>;
  let backend: HttpTestingController;
  let element: HTMLElement;

  const isList = (request: TestRequest['request']) =>
    request.method === 'GET' && request.url === '/api/v1/diagrams';

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Renders the page and answers the two initial requests. */
  async function render(
    options: {
      view?: DashboardViewKind;
      folderId?: string;
      diagrams?: Paginated<DiagramSummaryDto>;
      folders?: FolderDto[];
    } = {},
  ) {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardPage);
    fixture.componentRef.setInput('viewKind', options.view ?? 'all');
    if (options.folderId)
      fixture.componentRef.setInput('folderId', options.folderId);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();

    backend.expectOne('/api/v1/folders').flush(options.folders ?? []);
    const list = backend.expectOne((request) => isList(request));
    list.flush(options.diagrams ?? page([]));
    await settle();
    return list.request;
  }

  afterEach(() => backend.verify());

  it('asks for the newest edits first and lists what comes back', async () => {
    const request = await render({
      diagrams: page([
        diagram(),
        diagram({ id: 'd2', title: 'Data model', kind: 'er' }),
      ]),
    });
    expect(request.params.get('sort')).toBe('updatedAt');
    expect(request.params.get('order')).toBe('desc');
    expect(request.params.get('trashed')).toBeNull();
    expect(request.params.get('favorite')).toBeNull();

    const titles = [...element.querySelectorAll('fg-diagram-card .title')].map(
      (node) => node.textContent?.trim(),
    );
    expect(titles).toEqual(['Checkout flow', 'Data model']);
    expect(element.querySelector('h1')?.textContent).toContain('All diagrams');
    expect(element.querySelector('[role="status"]')?.textContent).toContain(
      '2 diagrams',
    );
    // Each card links to its editor.
    expect(
      element.querySelector('fg-diagram-card a.title')?.getAttribute('href'),
    ).toBe('/d/d1');
  });

  it('invites a new user to create their first diagram', async () => {
    await render();
    expect(element.querySelector('.empty h2')?.textContent).toContain(
      'Create your first diagram',
    );
    expect(
      element.querySelector('.empty .fg-btn--primary')?.textContent,
    ).toContain('New diagram');
  });

  it('shows the folder tree with diagram counts', async () => {
    await render({ folders: [work, specs] });
    const rows = [...element.querySelectorAll('.row--folder')];
    // Children stay collapsed until their parent is expanded.
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Work');
    expect(rows[0].querySelector('.row__count')?.textContent?.trim()).toBe('2');

    element
      .querySelector<HTMLButtonElement>('button[aria-label="Expand Work"]')
      ?.click();
    await settle();
    expect(
      [...element.querySelectorAll('.row--folder .row__label')].map((node) =>
        node.textContent?.trim(),
      ),
    ).toEqual(['Work', 'Specs']);
  });

  it('requests only favourites in the favourites view', async () => {
    const request = await render({ view: 'favorites' });
    expect(request.params.get('favorite')).toBe('true');
    expect(element.querySelector('.empty h2')?.textContent).toContain(
      'No favourites yet',
    );
  });

  it('shows a folder with its path, sub-folders and only its own diagrams', async () => {
    const request = await render({
      view: 'folder',
      folderId: 'f1',
      folders: [work, specs],
      diagrams: page([diagram({ folderId: 'f1' })]),
    });
    expect(request.params.get('folderId')).toBe('f1');
    expect(element.querySelector('h1')?.textContent).toContain('Work');
    expect(element.querySelector('.crumbs')?.textContent).toContain(
      'All diagrams',
    );
    expect(element.querySelector('.subfolder__name')?.textContent).toContain(
      'Specs',
    );
  });

  it('gathers the diagrams of a folder into one stack in "All diagrams"', async () => {
    await render({
      folders: [work, { ...specs, diagramCount: 1 }],
      diagrams: page([
        diagram({ id: 'd1', title: 'Latest in Work', folderId: 'f1' }),
        diagram({ id: 'd2', title: 'Loose one' }),
        diagram({ id: 'd3', title: 'In Specs', folderId: 'f2' }),
        diagram({ id: 'd4', title: 'Older in Work', folderId: 'f1' }),
      ]),
    });
    const items = [...element.querySelectorAll('.items > li')];
    expect(items).toHaveLength(2);
    // Where its latest diagram would be, and the sub-folder's in it too.
    const stack = items[0].querySelector('fg-folder-stack');
    expect(stack?.querySelector('a.title')?.textContent?.trim()).toBe('Work');
    expect(stack?.querySelector('a.title')?.getAttribute('href')).toBe(
      '/folder/f1',
    );
    expect(stack?.textContent).toContain('3 diagrams');
    expect(stack?.textContent).toContain('Latest in Work');
    expect(
      items[1].querySelector('fg-diagram-card .title')?.textContent,
    ).toContain('Loose one');
  });

  it('files a diagram dropped on a folder stack into that folder', async () => {
    await render({
      folders: [work],
      diagrams: page([
        diagram({ id: 'd1', folderId: 'f1' }),
        diagram({ id: 'd2', title: 'Loose one' }),
      ]),
    });
    const stack = element.querySelector('fg-folder-stack');
    if (!stack) throw new Error('stack missing');
    // (The test DOM has no DataTransfer: a stand-in with what is read.)
    const store = new Map([['application/x-freagram-diagram', 'd2']]);
    const drag = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', {
        value: {
          types: [...store.keys()],
          getData: (key: string) => store.get(key) ?? '',
          dropEffect: 'none',
        },
      });
      return event;
    };
    const over = drag('dragover');
    stack.dispatchEvent(over);
    fixture.detectChanges();
    expect(over.defaultPrevented).toBe(true);
    expect(stack.classList).toContain('is-drop-target');

    stack.dispatchEvent(drag('drop'));
    fixture.detectChanges();
    expect(stack.classList).not.toContain('is-drop-target');
    const move = backend.expectOne('/api/v1/diagrams/d2/move');
    expect(move.request.body).toEqual({ folderId: 'f1' });
    move.flush(diagram({ id: 'd2', folderId: 'f1' }));
    await fixture.whenStable();
    backend.expectOne('/api/v1/folders').flush([{ ...work, diagramCount: 3 }]);
    await settle();
    // Now one of the stack's diagrams: nothing is left on its own.
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(0);
    expect(element.querySelector('fg-folder-stack')?.textContent).toContain(
      '3 diagrams',
    );
  });

  it('shows each diagram on its own while searching', async () => {
    await render({
      folders: [work],
      diagrams: page([diagram({ folderId: 'f1' })]),
    });
    expect(element.querySelector('fg-folder-stack')).not.toBeNull();
    const input = element.querySelector<HTMLInputElement>('#diagram-search');
    if (!input) throw new Error('search input missing');
    input.value = 'check';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    await fixture.whenStable();
    backend
      .expectOne((request) => isList(request))
      .flush(page([diagram({ folderId: 'f1' })]));
    await settle();
    expect(element.querySelector('fg-folder-stack')).toBeNull();
    expect(element.querySelector('fg-diagram-card')).not.toBeNull();
  });

  it('explains a folder that no longer exists', async () => {
    await render({ view: 'folder', folderId: 'gone', folders: [work] });
    expect(element.querySelector('.empty h2')?.textContent).toContain(
      'This folder does not exist',
    );
  });

  it('lists the trash with a retention notice and the days left', async () => {
    const deletedAt = new Date(
      Date.now() - 5 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const request = await render({
      view: 'trash',
      diagrams: page([diagram({ deletedAt })]),
    });
    expect(request.params.get('trashed')).toBe('true');
    expect(element.querySelector('.banner')?.textContent).toContain('30 days');
    expect(
      element.querySelector('fg-diagram-card .meta')?.textContent,
    ).toContain('25 days left');
    // Trashed diagrams cannot be opened or starred.
    expect(element.querySelector('fg-diagram-card a.title')).toBeNull();
    expect(element.querySelector('fg-diagram-card .star')).toBeNull();
    expect(element.textContent).toContain('Empty trash');
  });

  it('searches title and content after the user stops typing', async () => {
    await render({ diagrams: page([diagram()]) });
    const input = element.querySelector<HTMLInputElement>('#diagram-search');
    if (!input) throw new Error('search input missing');
    for (const text of ['c', 'ca', 'cart']) {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
    }
    // Still within the debounce window: nothing has been requested yet.
    backend.expectNone((request) => isList(request));

    await new Promise((resolve) => setTimeout(resolve, 350));
    await fixture.whenStable();
    // One request for the final text, none for the intermediate ones.
    const search = backend.expectOne((request) => isList(request));
    expect(search.request.params.get('search')).toBe('cart');
    search.flush(page([]));
    await settle();
    expect(element.querySelector('.empty h2')?.textContent).toContain(
      'No matches',
    );
    expect(element.querySelector('.empty p')?.textContent).toContain('cart');
  });

  it('keeps the list on screen while another search is on its way', async () => {
    await render({ diagrams: page([diagram()]) });
    const input = element.querySelector<HTMLInputElement>('#diagram-search');
    if (!input) throw new Error('search input missing');
    input.value = 'check';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    await settle();

    // Asked for, not answered yet: no placeholders, the diagram is still
    // there, and the list says that it is busy.
    const search = backend.expectOne((request) => isList(request));
    expect(element.querySelector('.skeleton')).toBeNull();
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(1);
    const list = element.querySelector('.items');
    expect(list?.getAttribute('aria-busy')).toBe('true');
    expect(list?.classList).toContain('is-refreshing');

    search.flush(page([diagram({ id: 'd2', title: 'Checkout data' })]));
    await settle();
    expect(
      element.querySelector('.items')?.getAttribute('aria-busy'),
    ).toBeNull();
    expect(
      element.querySelector('fg-diagram-card .title')?.textContent,
    ).toContain('Checkout data');
  });

  it('starts another view empty, and without the search of the last one', async () => {
    await render({ diagrams: page([diagram()]) });
    const input = element.querySelector<HTMLInputElement>('#diagram-search');
    if (!input) throw new Error('search input missing');
    input.value = 'check';
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    await settle();
    backend.expectOne((request) => isList(request)).flush(page([diagram()]));
    await settle();

    // The same page, asked for the trash (as the router does it).
    fixture.componentRef.setInput('viewKind', 'trash');
    await settle();
    const trash = backend.expectOne((request) => isList(request));
    expect(trash.request.params.get('trashed')).toBe('true');
    expect(trash.request.params.get('search')).toBeNull();
    expect(input.value).toBe('');
    // What was listed belongs to the other view: placeholders, not that.
    expect(element.querySelector('.skeleton')).not.toBeNull();
    expect(element.querySelector('fg-diagram-card')).toBeNull();
    trash.flush(page([]));
    await settle();
    expect(element.querySelector('.empty h2')?.textContent).toContain(
      'The trash is empty',
    );
  });

  it('takes a diagram back out of the trash with "Undo"', async () => {
    await render({ diagrams: page([diagram()]) });
    element
      .querySelector<HTMLButtonElement>(
        'fg-diagram-card .actions button:last-child',
      )
      ?.click();
    await settle();
    const moveToTrash = [
      ...document.querySelectorAll<HTMLElement>('.fg-menu__item'),
    ].find((item) => item.textContent?.includes('Move to trash'));
    moveToTrash?.click();
    await settle();
    backend
      .expectOne(
        (request) =>
          request.method === 'DELETE' && request.url === '/api/v1/diagrams/d1',
      )
      .flush(null);
    await settle();
    backend.expectOne('/api/v1/folders').flush([]);
    await settle();
    expect(element.querySelector('fg-diagram-card')).toBeNull();

    // The confirmation offers to undo it.
    const toasts = TestBed.inject(ToastService);
    const toast = toasts.toasts().at(-1);
    expect(toast?.message).toContain('moved to the trash');
    expect(toast?.action?.label).toBe('Undo');
    if (toast) toasts.act(toast);
    await settle();
    backend
      .expectOne(
        (request) =>
          request.method === 'POST' &&
          request.url === '/api/v1/diagrams/d1/restore',
      )
      .flush(diagram());
    await settle();
    backend.expectOne('/api/v1/folders').flush([]);
    backend.expectOne((request) => isList(request)).flush(page([diagram()]));
    await settle();
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(1);
  });

  it('stars a diagram immediately and rolls back if the server refuses', async () => {
    await render({ diagrams: page([diagram()]) });
    const star = () =>
      element.querySelector<HTMLButtonElement>('fg-diagram-card .star');
    expect(star()?.getAttribute('aria-pressed')).toBe('false');

    star()?.click();
    fixture.detectChanges();
    expect(star()?.getAttribute('aria-pressed')).toBe('true'); // optimistic

    const patch = backend.expectOne('/api/v1/diagrams/d1');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ isFavorite: true });
    patch.flush(
      {
        statusCode: 500,
        code: 'internal_error',
        message: 'Something went wrong on our side',
      },
      { status: 500, statusText: 'Server Error' },
    );
    await settle();
    expect(star()?.getAttribute('aria-pressed')).toBe('false');
  });

  it('offers a retry when the list cannot be loaded', async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardPage);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    backend.expectOne('/api/v1/folders').flush([]);
    backend
      .expectOne((request) => isList(request))
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    const alert = element.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Could not load your diagrams');
    alert?.querySelector<HTMLButtonElement>('button')?.click();
    backend.expectOne((request) => isList(request)).flush(page([diagram()]));
    await settle();
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(1);
  });

  it('remembers the chosen layout and sort order', async () => {
    await render({ diagrams: page([diagram()]) });
    element
      .querySelector<HTMLButtonElement>('button[aria-label="List view"]')
      ?.click();
    await settle();
    expect(element.querySelector('.items--list')).not.toBeNull();
    expect(localStorage.getItem('freagram.dashboard.layout')).toBe('list');

    const select = element.querySelector<HTMLSelectElement>('#diagram-sort');
    if (!select) throw new Error('sort select missing');
    select.value = 'title:asc';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    const sorted = backend.expectOne((request) => isList(request));
    expect(sorted.request.params.get('sort')).toBe('title');
    expect(sorted.request.params.get('order')).toBe('asc');
    sorted.flush(page([diagram()]));
    await settle();
    expect(localStorage.getItem('freagram.dashboard.sort')).toBe('title:asc');
  });

  it('loads further pages on demand', async () => {
    await render({ diagrams: page([diagram()], 2) });
    const more = [
      ...element.querySelectorAll<HTMLButtonElement>('.footer button'),
    ].find((button) => button.textContent?.includes('Load more'));
    expect(more).toBeDefined();
    more?.click();
    const next = backend.expectOne((request) => isList(request));
    expect(next.request.params.get('page')).toBe('2');
    next.flush({
      items: [diagram({ id: 'd2', title: 'Second' })],
      total: 2,
      page: 2,
      pageSize: 60,
    });
    await settle();
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(2);
    expect(element.querySelector('.footer')?.textContent).not.toContain(
      'Load more',
    );
  });

  // --- Shared with me ----------------------------------------------------------------
  const sharedDiagram = (overrides: Partial<DiagramSummaryDto> = {}) =>
    diagram({
      id: 's1',
      title: 'Launch plan',
      ownerId: 'u2',
      ownerName: 'Grace Hopper',
      role: 'editor',
      ...overrides,
    });
  const menuItems = () =>
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.cdk-overlay-container [role="menuitem"]',
      ),
    ].map((item) => item.textContent?.trim());
  const clickMenuItem = (label: string) =>
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.cdk-overlay-container [role="menuitem"]',
      ),
    ]
      .find((item) => item.textContent?.trim() === label)
      ?.click();

  it('lists what other people shared, with whose it is and what is allowed', async () => {
    const request = await render({
      view: 'shared',
      diagrams: page([
        sharedDiagram(),
        sharedDiagram({ id: 's2', title: 'Org chart', role: 'viewer' }),
      ]),
    });
    expect(request.params.get('shared')).toBe('true');
    expect(request.params.get('folderId')).toBeNull();
    expect(element.querySelector('h1')?.textContent).toContain(
      'Shared with me',
    );

    const cards = [...element.querySelectorAll('fg-diagram-card')];
    expect(
      cards.map((card) => card.querySelector('.meta')?.textContent),
    ).toEqual([
      expect.stringContaining('shared by Grace Hopper'),
      expect.stringContaining('shared by Grace Hopper'),
    ]);
    expect(
      cards.map((card) => card.querySelector('.access')?.textContent?.trim()),
    ).toEqual(['Can edit', 'View only']);
    // Starring and filing are the owner's: not offered here.
    expect(element.querySelector('fg-diagram-card .star')).toBeNull();
    expect(cards[0].getAttribute('draggable')).toBeNull();
  });

  it("offers only what makes sense for someone else's diagram", async () => {
    await render({ view: 'shared', diagrams: page([sharedDiagram()]) });
    element
      .querySelector<HTMLButtonElement>(
        '[aria-label="Actions for Launch plan"]',
      )
      ?.click();
    await settle();
    expect(menuItems()).toEqual([
      'Open',
      'Make a copy of my own',
      'Remove from my list…',
    ]);
  });

  it('removes a shared diagram from the list after confirmation', async () => {
    await render({ view: 'shared', diagrams: page([sharedDiagram()]) });
    element
      .querySelector<HTMLButtonElement>(
        '[aria-label="Actions for Launch plan"]',
      )
      ?.click();
    await settle();
    clickMenuItem('Remove from my list…');
    await settle();

    const dialog = document.querySelector('.cdk-overlay-container .fg-dialog');
    expect(dialog?.textContent).toContain(
      'Remove “Launch plan” from your list?',
    );
    expect(dialog?.textContent).toContain(
      'Grace Hopper can share it with you again',
    );
    [...(dialog?.querySelectorAll('button') ?? [])]
      .find((button) => button.textContent?.trim() === 'Remove')
      ?.click();
    await settle();

    const leave = backend.expectOne('/api/v1/diagrams/s1/collaborators/me');
    expect(leave.request.method).toBe('DELETE');
    leave.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(0);
    expect(element.querySelector('.empty h2')?.textContent).toContain(
      'Nothing has been shared with you yet',
    );
  });

  it("copies a shared diagram into the user's own diagrams", async () => {
    await render({ view: 'shared', diagrams: page([sharedDiagram()]) });
    element
      .querySelector<HTMLButtonElement>(
        '[aria-label="Actions for Launch plan"]',
      )
      ?.click();
    await settle();
    clickMenuItem('Make a copy of my own');
    await settle();

    const copy = backend.expectOne('/api/v1/diagrams/s1/duplicate');
    copy.flush(
      diagram({
        id: 'c1',
        title: 'Launch plan (copy)',
        ownerName: 'Ada Lovelace',
      }),
    );
    await settle();
    // The shared list itself did not change: nothing is reloaded.
    expect(element.querySelectorAll('fg-diagram-card')).toHaveLength(1);
  });

  it('links to the shared view from the sidebar', async () => {
    await render();
    const links = [
      ...element.querySelectorAll<HTMLAnchorElement>(
        'fg-folder-sidebar .views a',
      ),
    ].map((link) => [link.textContent?.trim(), link.getAttribute('href')]);
    expect(links).toEqual([
      ['All diagrams', '/'],
      ['Favourites', '/favorites'],
      ['Shared with me', '/shared'],
      ['Trash', '/trash'],
    ]);
  });
});
