import { HttpErrorResponse } from '@angular/common/http';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type CreateApiKeyDto,
  type CreatedApiKeyDto,
  MCP_PROMPTS,
  MCP_TOOLS,
} from '@freagram/shared';
import { ApiKeysApi } from '../../core/api/api-keys.api';
import { ToastService } from '../../core/ui/toast';
import { ConnectPage } from './connect.page';
import { KEY_PLACEHOLDER } from './snippets';

const SECRET = `fgAb12Cd34Ef_${'s'.repeat(43)}`;

describe('ConnectPage', () => {
  let fixture: ComponentFixture<ConnectPage>;
  let element: HTMLElement;
  let created: CreateApiKeyDto[];
  let failWith: HttpErrorResponse | null;
  let clipboard: string[];

  async function render() {
    created = [];
    failWith = null;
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
      imports: [ConnectPage],
      providers: [
        provideRouter([]),
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        {
          provide: ApiKeysApi,
          useValue: {
            create: (body: CreateApiKeyDto): Promise<CreatedApiKeyDto> => {
              if (failWith) return Promise.reject(failWith);
              created.push(body);
              return Promise.resolve({
                id: 'k1',
                name: body.name,
                prefix: 'fgAb12Cd34Ef',
                scopes: body.scopes,
                createdAt: '2026-06-01T12:00:00.000Z',
                lastUsedAt: null,
                key: SECRET,
              });
            },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ConnectPage);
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
  const mcpUrl = () => `${window.location.origin}/mcp`;
  const snippet = () =>
    element.querySelector('.snippet__code')?.textContent ?? '';
  const tabs = () => [...element.querySelectorAll<HTMLElement>('[role="tab"]')];
  const tab = (label: string) => {
    const found = tabs().find((item) => item.textContent?.trim() === label);
    if (!found) throw new Error(`no tab ${label}`);
    return found;
  };
  const createKey = async () => {
    element
      .querySelector('form.new-key')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };

  it('shows where the MCP server is', async () => {
    await render();
    expect(element.querySelector('#mcp-url')?.textContent).toBe(mcpUrl());
    expect(mcpUrl()).toMatch(/^https?:\/\/[^/]+\/mcp$/);

    element
      .querySelector<HTMLButtonElement>(
        '[aria-label="Copy the server address"]',
      )
      ?.click();
    await settle();
    expect(clipboard).toEqual([mcpUrl()]);
  });

  it('starts on the Claude Code command, with a placeholder for the key', async () => {
    await render();
    expect(tab('Claude Code').getAttribute('aria-selected')).toBe('true');
    expect(snippet()).toBe(
      `claude mcp add --transport http freagram ${mcpUrl()} --header "Authorization: Bearer YOUR_API_KEY"`,
    );
    expect(element.querySelector('.panel')?.textContent).toContain(
      'Replace YOUR_API_KEY with a key',
    );
  });

  it('creates a read-and-write key for the agent and fills it in', async () => {
    await render();
    await createKey();

    expect(created).toEqual([
      { name: 'Claude Code', scopes: ['diagrams:read', 'diagrams:write'] },
    ]);
    expect(snippet()).toContain(`Bearer ${SECRET}`);
    expect(snippet()).not.toContain('YOUR_API_KEY');
    expect(element.querySelector('.created')?.textContent).toContain(
      'cannot show it again',
    );
    // The form is replaced by the key: there is nothing to submit twice.
    expect(element.querySelector('form.new-key')).toBeNull();
  });

  it('can create a key that only reads', async () => {
    await render();
    const access = element.querySelector<HTMLSelectElement>(
      '#connect-key-access',
    );
    if (!access) throw new Error('no access select');
    access.value = 'read';
    access.dispatchEvent(new Event('change'));
    const name = element.querySelector<HTMLInputElement>('#connect-key-name');
    if (!name) throw new Error('no name field');
    name.value = 'Dashboard bot';
    name.dispatchEvent(new Event('input'));
    await settle();
    await createKey();
    expect(created).toEqual([
      { name: 'Dashboard bot', scopes: ['diagrams:read'] },
    ]);
  });

  it('copies the complete setup, key included', async () => {
    await render();
    await createKey();
    element
      .querySelector<HTMLButtonElement>(
        '[aria-label="Copy the setup for Claude Code"]',
      )
      ?.click();
    await settle();
    expect(clipboard.at(-1)).toBe(
      `claude mcp add --transport http freagram ${mcpUrl()} --header "Authorization: Bearer ${SECRET}"`,
    );
  });

  it('takes the key off the page again when asked', async () => {
    await render();
    await createKey();
    [...element.querySelectorAll<HTMLButtonElement>('.created button')]
      .find((button) => button.textContent?.includes('Take the key off'))
      ?.click();
    await settle();
    expect(element.textContent).not.toContain(SECRET);
    expect(snippet()).toContain('YOUR_API_KEY');
    expect(element.querySelector('form.new-key')).not.toBeNull();
  });

  it('says why a key could not be created', async () => {
    await render();
    failWith = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        statusCode: 409,
        code: 'too_many_api_keys',
        message: 'You have 100 active API keys.',
      },
    });
    await createKey();
    expect(
      element.querySelector('form.new-key + [role="alert"]')?.textContent,
    ).toContain('You have 100 active API keys.');
    expect(snippet()).toContain('YOUR_API_KEY');
  });

  it('switches between clients like a tab list', async () => {
    await render();
    expect(tabs().map((item) => item.textContent?.trim())).toEqual([
      'Claude Code',
      'Cursor',
      'VS Code',
      'Claude Desktop',
      'Other clients',
    ]);
    // Only the selected tab is in the tab order.
    expect(tabs().map((item) => item.getAttribute('tabindex'))).toEqual([
      '0',
      '-1',
      '-1',
      '-1',
      '-1',
    ]);

    tab('Cursor').click();
    await settle();
    expect(tab('Cursor').getAttribute('aria-selected')).toBe('true');
    const panel = element.querySelector('[role="tabpanel"]');
    expect(panel?.getAttribute('aria-labelledby')).toBe('tab-cursor');
    expect(panel?.querySelector('.snippet__label')?.textContent?.trim()).toBe(
      '~/.cursor/mcp.json',
    );
    expect(JSON.parse(snippet()).mcpServers.freagram.url).toBe(mcpUrl());

    tab('Cursor').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    await settle();
    expect(tab('VS Code').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('VS Code'));

    tab('VS Code').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    await settle();
    expect(tab('Claude Code').getAttribute('aria-selected')).toBe('true');
    tab('Claude Code').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    await settle();
    expect(tab('Other clients').getAttribute('aria-selected')).toBe('true');
  });

  it('explains connecting by signing in, for claude.ai and ChatGPT', async () => {
    await render();
    const signin = element.querySelector('.signin');
    expect(signin?.textContent).toContain('Add custom connector');
    expect(signin?.textContent).toContain('ChatGPT');
    expect(signin?.textContent).toContain(`${window.location.origin}/mcp`);
    expect(signin?.textContent).toContain('visualize_text');
    expect(signin?.textContent).not.toContain(KEY_PLACEHOLDER);
  });

  it('lists the prompts the server offers', async () => {
    await render();
    const listed = [...element.querySelectorAll('.prompt-list code')].map(
      (node) => node.textContent,
    );
    expect(listed).toEqual(MCP_PROMPTS.map((prompt) => prompt.name));
  });

  it('lists every tool the server offers, by what it needs', async () => {
    await render();
    const listed = [...element.querySelectorAll('.tool-list code')].map(
      (node) => node.textContent,
    );
    expect(listed.sort()).toEqual(MCP_TOOLS.map((tool) => tool.name).sort());
    const groups = [...element.querySelectorAll('.tools__groups > div')].map(
      (group) => ({
        scope: group.querySelector('.fg-badge')?.textContent,
        count: group.querySelectorAll('li').length,
      }),
    );
    expect(groups).toEqual([
      {
        scope: 'diagrams:read',
        count: MCP_TOOLS.filter((tool) => tool.scope === 'diagrams:read')
          .length,
      },
      {
        scope: 'diagrams:write',
        count: MCP_TOOLS.filter((tool) => tool.scope === 'diagrams:write')
          .length,
      },
      {
        scope: 'diagrams:share',
        count: MCP_TOOLS.filter((tool) => tool.scope === 'diagrams:share')
          .length,
      },
    ]);
    expect(element.querySelector('.tools')?.textContent).toContain(
      'diagram://{id}',
    );
  });
});
