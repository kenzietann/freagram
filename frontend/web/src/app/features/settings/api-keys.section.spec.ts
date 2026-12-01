import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  ApiKeyDto,
  CreateApiKeyDto,
  CreatedApiKeyDto,
} from '@freagram/shared';
import { ApiKeysApi } from '../../core/api/api-keys.api';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { ToastService } from '../../core/ui/toast';
import { ApiKeysSection } from './api-keys.section';

const SECRET = `fgAb12Cd34Ef_${'s'.repeat(43)}`;

const listed = (overrides: Partial<ApiKeyDto> = {}): ApiKeyDto => ({
  id: 'k1',
  name: 'Release bot',
  prefix: 'fgZz99Yy88Xx',
  scopes: ['diagrams:read', 'diagrams:write'],
  createdAt: '2026-05-01T09:00:00.000Z',
  lastUsedAt: null,
  ...overrides,
});

class FakeApi {
  keys: ApiKeyDto[] = [];
  failNext: HttpErrorResponse | null = null;
  readonly created: CreateApiKeyDto[] = [];
  readonly revoked: string[] = [];

  private answer<T>(result: () => T): Promise<T> {
    if (this.failNext) {
      const error = this.failNext;
      this.failNext = null;
      return Promise.reject(error);
    }
    return Promise.resolve(result());
  }

  list() {
    return this.answer(() => [...this.keys]);
  }
  create(body: CreateApiKeyDto) {
    return this.answer((): CreatedApiKeyDto => {
      this.created.push(body);
      const key = listed({
        id: `k${this.keys.length + 2}`,
        name: body.name,
        prefix: 'fgAb12Cd34Ef',
        scopes: body.scopes,
      });
      this.keys = [key, ...this.keys];
      return { ...key, key: SECRET };
    });
  }
  revoke(id: string) {
    return this.answer(() => {
      this.revoked.push(id);
      this.keys = this.keys.filter((key) => key.id !== id);
    });
  }
}

describe('ApiKeysSection', () => {
  let fixture: ComponentFixture<ApiKeysSection>;
  let element: HTMLElement;
  let api: FakeApi;
  let toasts: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let confirmAnswer: boolean;
  let confirmations: Array<{ title: string }>;
  let clipboard: string[];

  async function render(prepare: (api: FakeApi) => void = () => undefined) {
    api = new FakeApi();
    prepare(api);
    toasts = { success: vi.fn(), error: vi.fn() };
    confirmAnswer = true;
    confirmations = [];
    clipboard = [];
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: (text: string) => {
          clipboard.push(text);
          return Promise.resolve();
        },
      },
    });
    await TestBed.configureTestingModule({
      imports: [ApiKeysSection],
      providers: [
        provideRouter([]),
        { provide: ApiKeysApi, useValue: api },
        { provide: ToastService, useValue: toasts },
        {
          provide: ConfirmService,
          useValue: {
            confirm: (options: { title: string }) => {
              confirmations.push(options);
              return Promise.resolve(confirmAnswer);
            },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ApiKeysSection);
    element = fixture.nativeElement as HTMLElement;
    await settle();
  }

  afterEach(() => vi.unstubAllGlobals());

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };
  const typeName = async (value: string) => {
    const input = element.querySelector<HTMLInputElement>('#api-key-name');
    if (!input) throw new Error('no name field');
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const scopeBox = (scope: string) => {
    const label = [...element.querySelectorAll('.scope')].find((candidate) =>
      candidate.querySelector('.scope__id')?.textContent?.includes(scope),
    );
    const box = label?.querySelector<HTMLInputElement>('input');
    if (!box) throw new Error(`no checkbox for ${scope}`);
    return box;
  };
  const setScope = async (scope: string, on: boolean) => {
    const box = scopeBox(scope);
    box.checked = on;
    box.dispatchEvent(new Event('change'));
    await settle();
  };
  const submit = async () => {
    element
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };
  const rows = () =>
    [...element.querySelectorAll('.keys .key')].map((row) => ({
      name: row.querySelector('.key__name')?.textContent?.trim(),
      meta: row
        .querySelector('.key__meta')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
      scopes: [...row.querySelectorAll('.key__scopes .fg-badge')].map((badge) =>
        badge.textContent?.trim(),
      ),
    }));
  const error = () =>
    element.querySelector('form [role="alert"]')?.textContent?.trim();

  it('explains that there are no keys yet', async () => {
    await render();
    expect(element.querySelector('.state')?.textContent).toContain(
      'No keys yet',
    );
    expect(element.querySelector('.created')).toBeNull();
  });

  it('lists keys by prefix, never by secret', async () => {
    await render((server) => {
      server.keys = [
        listed({ lastUsedAt: new Date(Date.now() - 5 * 60_000).toISOString() }),
        listed({ id: 'k2', name: 'Reader', scopes: ['diagrams:read'] }),
      ];
    });
    expect(rows()).toEqual([
      {
        name: 'Release bot',
        meta: expect.stringMatching(
          /^fgZz99Yy88Xx_… · created May 1, 2026 · last used 5 minutes ago$/,
        ),
        scopes: ['Read diagrams', 'Create and change diagrams'],
      },
      {
        name: 'Reader',
        meta: expect.stringContaining('never used'),
        scopes: ['Read diagrams'],
      },
    ]);
  });

  it('creates a read-only key by default and shows it once', async () => {
    await render();
    expect(scopeBox('diagrams:read').checked).toBe(true);
    expect(scopeBox('diagrams:write').checked).toBe(false);

    await typeName('  Claude Code  ');
    await submit();

    expect(api.created).toEqual([
      { name: 'Claude Code', scopes: ['diagrams:read'] },
    ]);
    const shown = element.querySelector('.created');
    expect(shown?.textContent).toContain('Your new key “Claude Code”');
    expect(shown?.textContent).toContain('only time it is shown');
    expect(shown?.querySelector<HTMLInputElement>('.created__key')?.value).toBe(
      SECRET,
    );
    // It is in the list too — by prefix only.
    expect(rows()[0].name).toBe('Claude Code');
    expect(element.querySelector('.keys')?.textContent).not.toContain(SECRET);
    // The form is ready for the next key.
    expect(
      element.querySelector<HTMLInputElement>('#api-key-name')?.value,
    ).toBe('');
  });

  it('creates a key with the chosen scopes', async () => {
    await render();
    await typeName('Agent');
    await setScope('diagrams:write', true);
    await submit();
    expect(api.created[0].scopes).toEqual(['diagrams:read', 'diagrams:write']);
  });

  it('copies the new key and forgets it when told to', async () => {
    await render();
    await typeName('Agent');
    await submit();

    const copy = [
      ...element.querySelectorAll<HTMLButtonElement>('.created button'),
    ].find((button) => button.textContent?.includes('Copy'));
    copy?.click();
    await settle();
    expect(clipboard).toEqual([SECRET]);
    expect(copy?.textContent).toContain('Copied');

    [...element.querySelectorAll<HTMLButtonElement>('.created button')]
      .find((button) => button.textContent?.includes('I have stored it'))
      ?.click();
    await settle();
    expect(element.querySelector('.created')).toBeNull();
    expect(element.textContent).not.toContain(SECRET);
  });

  it('asks for a name and at least one scope before calling the server', async () => {
    await render();
    await submit();
    expect(error()).toContain('Give the key a name');

    await typeName('Agent');
    expect(error()).toBe('');
    await setScope('diagrams:read', false);
    await submit();
    expect(error()).toContain('Choose at least one');
    expect(api.created).toEqual([]);
  });

  it("shows the server's reason when a key cannot be created", async () => {
    await render();
    api.failNext = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        statusCode: 409,
        code: 'too_many_api_keys',
        message: 'You have 100 active API keys.',
      },
    });
    await typeName('One too many');
    await submit();
    expect(error()).toContain('You have 100 active API keys.');
    expect(element.querySelector('.created')).toBeNull();
    // What was typed is still there.
    expect(
      element.querySelector<HTMLInputElement>('#api-key-name')?.value,
    ).toBe('One too many');
  });

  it('revokes a key only after confirmation', async () => {
    await render((server) => {
      server.keys = [listed()];
    });
    const revoke = () =>
      element
        .querySelector<HTMLButtonElement>(
          '[aria-label="Revoke the key Release bot"]',
        )
        ?.click();

    confirmAnswer = false;
    revoke();
    await settle();
    expect(confirmations[0].title).toBe('Revoke “Release bot”?');
    expect(api.revoked).toEqual([]);
    expect(rows()).toHaveLength(1);

    confirmAnswer = true;
    revoke();
    await settle();
    expect(api.revoked).toEqual(['k1']);
    expect(rows()).toHaveLength(0);
    expect(toasts.success).toHaveBeenCalledWith('“Release bot” revoked');
  });

  it('offers a retry when the keys cannot be loaded', async () => {
    await render((server) => {
      server.failNext = new HttpErrorResponse({ status: 500, statusText: 'x' });
      server.keys = [listed()];
    });
    const alert = element.querySelector('section [role="alert"]');
    expect(alert?.textContent).toContain('Could not load your API keys');
    alert?.querySelector<HTMLButtonElement>('button')?.click();
    await settle();
    expect(rows()).toHaveLength(1);
  });

  it('links to the API reference and to connecting an agent', async () => {
    await render();
    const links = [
      ...element.querySelectorAll<HTMLAnchorElement>('.section__lead a'),
    ].map((link) => [link.textContent?.trim(), link.getAttribute('href')]);
    expect(links).toEqual([
      ['Connect an AI agent', '/connect'],
      ['API reference', '/api/docs'],
    ]);
  });
});
