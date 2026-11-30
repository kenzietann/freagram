import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  type TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DiagramSummaryDto, FolderDto, Paginated } from '@freagram/shared';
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
    ownerId: 'u1',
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
});
