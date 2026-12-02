import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import type {
  JoinedDiagramDto,
  SharedDiagramDto,
  UserDto,
} from '@freagram/shared';
import { SharingApi } from '../../core/api/sharing.api';
import { AuthService } from '../../core/auth/auth.service';
import { MermaidRenderer } from '../../core/mermaid/mermaid-renderer';
import { ToastService } from '../../core/ui/toast';
import { ExportDialogService } from '../editor/export-dialog';
import { FakeRenderer } from '../editor/testing';
import { SharedPage } from './shared.page';
import { ThemeService } from '../../core/theme/theme.service';

const CODE = 'flowchart TD\n  Draft --> Publish\n';

const sharedDiagram = (
  overrides: Partial<SharedDiagramDto> = {},
): SharedDiagramDto => ({
  id: 'd1',
  title: 'Launch plan',
  code: CODE,
  kind: 'flowchart',
  theme: 'blueprint',
  layout: 'elk',
  version: 3,
  updatedAt: '2026-06-01T12:00:00.000Z',
  role: 'viewer',
  expiresAt: null,
  access: null,
  ...overrides,
});

const ada: UserDto = {
  id: 'u1',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  username: null,
  hasPassword: false,
  emailVerified: true,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function httpError(status: number) {
  return new HttpErrorResponse({
    status,
    statusText: 'x',
    error: { statusCode: status, code: 'x', message: 'The link is gone' },
  });
}

/** jsdom has no layout engine; the canvas observes its own size. */
function installLayoutStubs() {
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

describe('SharedPage', () => {
  afterEach(() => localStorage.removeItem('freagram.theme'));
  let fixture: ComponentFixture<SharedPage>;
  let element: HTMLElement;
  let renderer: FakeRenderer;
  let api: {
    open: ReturnType<
      typeof vi.fn<(token: string) => Promise<SharedDiagramDto>>
    >;
    join: ReturnType<
      typeof vi.fn<(token: string) => Promise<JoinedDiagramDto>>
    >;
  };
  let navigate: ReturnType<typeof vi.fn>;

  async function open(
    options: {
      shared?: SharedDiagramDto | HttpErrorResponse;
      user?: UserDto | null;
      join?: string;
    } = {},
  ) {
    installLayoutStubs();
    renderer = new FakeRenderer();
    const answer = options.shared ?? sharedDiagram();
    api = {
      open: vi.fn(() =>
        answer instanceof HttpErrorResponse
          ? Promise.reject(answer)
          : Promise.resolve(answer),
      ),
      join: vi.fn(() =>
        Promise.resolve<JoinedDiagramDto>({ diagramId: 'd1', role: 'editor' }),
      ),
    };
    const user = options.user ?? null;

    await TestBed.configureTestingModule({
      imports: [SharedPage],
      providers: [
        provideRouter([]),
        { provide: SharingApi, useValue: api },
        { provide: MermaidRenderer, useValue: renderer },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => user !== null,
            user: () => user,
          },
        },
      ],
    }).compileComponents();
    navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);

    fixture = TestBed.createComponent(SharedPage);
    fixture.componentRef.setInput('token', 'tok-123');
    if (options.join !== undefined) {
      fixture.componentRef.setInput('join', options.join);
    }
    element = fixture.nativeElement as HTMLElement;
    await settle();
    await settle();
  }

  afterEach(() => vi.unstubAllGlobals());

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const primary = () =>
    element.querySelector<HTMLElement>('.actions .fg-btn--primary');
  const heading = () => element.querySelector('h1')?.textContent?.trim();
  const menuItem = (label: string) =>
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.cdk-overlay-container [role="menuitem"]',
      ),
    ].find((item) => item.textContent?.trim() === label);

  it('shows the diagram read-only, drawn in its own theme', async () => {
    // (A dark theme on a dark page: drawn as it is.)
    localStorage.setItem('freagram.theme', 'dark');
    await open();
    expect(api.open).toHaveBeenCalledWith('tok-123');
    expect(heading()).toBe('Launch plan');
    expect(document.title).toBe('Launch plan — Freagram');
    expect(element.querySelector('.fg-badge')?.textContent?.trim()).toBe(
      'View only',
    );
    expect(renderer.calls).toEqual([
      { code: CODE, theme: 'blueprint', layout: 'elk' },
    ]);
    expect(
      element.querySelector('fg-diagram-canvas .surface svg'),
    ).not.toBeNull();
    // Nothing on this page can change the diagram.
    expect(element.querySelector('fg-code-editor, textarea, input')).toBeNull();
  });

  it('asks search engines not to index it, and stops asking on leaving', async () => {
    await open();
    const meta = TestBed.inject(Meta);
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    fixture.destroy();
    expect(meta.getTag('name="robots"')).toBeNull();
  });

  it('offers an anonymous visitor to sign in — to edit, if the link allows it', async () => {
    await open();
    const signIn = element.querySelector<HTMLAnchorElement>('.actions a');
    expect(signIn?.textContent?.trim()).toBe('Sign in');
    expect(signIn?.getAttribute('href')).toBe(
      '/login?returnTo=%2Fs%2Ftok-123%3Fjoin%3D1',
    );
    expect(primary()).toBeNull();
    expect(element.querySelector('fg-user-menu button')).toBeNull();
  });

  it('makes signing in the main action on an edit link', async () => {
    await open({ shared: sharedDiagram({ role: 'editor' }) });
    expect(element.querySelector('.fg-badge')?.textContent?.trim()).toBe(
      'Shared for editing',
    );
    expect(primary()?.textContent?.trim()).toBe('Sign in to edit');
    expect(primary()?.tagName).toBe('A');
  });

  it('lets a signed-in visitor take an edit link into the editor', async () => {
    await open({ shared: sharedDiagram({ role: 'editor' }), user: ada });
    expect(primary()?.textContent?.trim()).toBe('Edit this diagram');

    primary()?.click();
    await settle();
    expect(api.join).toHaveBeenCalledWith('tok-123');
    expect(navigate).toHaveBeenCalledWith(['/d', 'd1']);
  });

  it('lets a signed-in visitor keep a view link', async () => {
    await open({ user: ada });
    expect(primary()?.textContent?.trim()).toBe('Keep in “Shared with me”');
    primary()?.click();
    await settle();
    expect(api.join).toHaveBeenCalledWith('tok-123');
    expect(navigate).toHaveBeenCalledWith(['/d', 'd1']);
  });

  it('opens the editor directly for someone who already has access', async () => {
    await open({ shared: sharedDiagram({ access: 'owner' }), user: ada });
    expect(primary()?.textContent?.trim()).toBe('Open in the editor');
    primary()?.click();
    await settle();
    expect(api.join).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/d', 'd1']);
  });

  it('continues into the editor after signing in to edit', async () => {
    await open({
      shared: sharedDiagram({ role: 'editor' }),
      user: ada,
      join: '1',
    });
    expect(api.join).toHaveBeenCalledWith('tok-123');
    expect(navigate).toHaveBeenCalledWith(['/d', 'd1']);
  });

  it('does not join on its own just because the address says so', async () => {
    await open({ shared: sharedDiagram({ role: 'editor' }), join: '1' });
    expect(api.join).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(primary()?.textContent?.trim()).toBe('Sign in to edit');
  });

  it('shows what is true when joining fails because the link was revoked', async () => {
    await open({ shared: sharedDiagram({ role: 'editor' }), user: ada });
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    api.join.mockRejectedValueOnce(httpError(410));
    api.open.mockRejectedValueOnce(httpError(410));

    primary()?.click();
    await settle();
    await settle();
    expect(error).toHaveBeenCalledWith('The link is gone');
    expect(navigate).not.toHaveBeenCalled();
    expect(heading()).toBe('This link is no longer active');
  });

  it('draws a dark diagram in its light twin on a light page', async () => {
    localStorage.setItem('freagram.theme', 'light');
    await open();
    expect(renderer.calls.at(-1)?.theme).toBe('blueline');

    TestBed.inject(ThemeService).preference.set('dark');
    fixture.detectChanges();
    await settle();
    expect(renderer.calls.at(-1)?.theme).toBe('blueprint');
  });

  it('exports and copies like the editor does', async () => {
    localStorage.setItem('freagram.theme', 'dark');
    await open();
    const opened = vi
      .spyOn(TestBed.inject(ExportDialogService), 'open')
      .mockImplementation(() => undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });

    const exportButton = element.querySelector<HTMLButtonElement>(
      '[aria-label="Export"]',
    );
    exportButton?.click();
    await settle();
    menuItem('PNG…')?.click();
    await settle();
    expect(opened.mock.calls[0][0]).toMatchObject({
      title: 'Launch plan',
      code: CODE,
      style: { theme: 'blueprint', layout: 'elk' },
      format: 'png',
    });

    exportButton?.click();
    await settle();
    menuItem('Copy Mermaid code')?.click();
    await settle();
    expect(writeText).toHaveBeenCalledWith(CODE);
  });

  it('explains a diagram that cannot be drawn', async () => {
    await open({
      shared: sharedDiagram({ code: 'flowchart TD\n  oops ->\n' }),
    });
    expect(element.querySelector('.banner')?.textContent).toContain(
      'cannot be drawn right now',
    );
    expect(element.querySelector('.banner')?.textContent).toContain('line 2');
    expect(
      element.querySelector<HTMLButtonElement>('[aria-label="Export"]')
        ?.disabled,
    ).toBe(true);
  });

  it.each([
    [404, 'This link does not lead anywhere'],
    [410, 'This link is no longer active'],
  ])('explains a %i', async (status, title) => {
    await open({ shared: httpError(status) });
    expect(heading()).toBe(title);
    expect(element.querySelector('fg-diagram-canvas')).toBeNull();
    expect(renderer.calls).toEqual([]);
  });

  it('offers a retry when the server cannot be reached', async () => {
    await open({ shared: httpError(0) });
    expect(heading()).toBe('Could not open the diagram');

    api.open.mockResolvedValueOnce(sharedDiagram());
    element.querySelector<HTMLButtonElement>('main button')?.click();
    await settle();
    await settle();
    expect(heading()).toBe('Launch plan');
  });
});
