import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type ApiScope,
  type CreatedApiKeyDto,
  DIAGRAM_URI_TEMPLATE,
  MAX_API_KEY_NAME_LENGTH,
  MCP_PATH,
  MCP_PROMPTS,
  MCP_TOOLS,
} from '@freagram/shared';
import { Check, Copy, KeyRound, TriangleAlert } from 'lucide';
import { apiErrorMessage } from '../../core/api/api-error';
import { ApiKeysApi } from '../../core/api/api-keys.api';
import { Icon } from '../../core/ui/icon';
import { ToastService } from '../../core/ui/toast';
import { KEY_PLACEHOLDER, clientSetups } from './snippets';
import { I18n, msg } from '../../core/i18n/i18n.service';

type Access = 'share' | 'read-write' | 'read';

const ACCESS_SCOPES: Record<Access, ApiScope[]> = {
  share: ['diagrams:read', 'diagrams:write', 'diagrams:share'],
  'read-write': ['diagrams:read', 'diagrams:write'],
  read: ['diagrams:read'],
};
const COPIED_FEEDBACK_MS = 2000;

/**
 * How to connect an AI agent to Freagram's MCP server: the address, a key,
 * and copy-paste setup for the common clients.
 */
@Component({
  selector: 'fg-connect-page',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './connect.page.html',
  styleUrl: './connect.page.scss',
})
export class ConnectPage {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  private readonly api = inject(ApiKeysApi);
  private readonly toasts = inject(ToastService);

  protected readonly icons = {
    copy: Copy,
    check: Check,
    key: KeyRound,
    warning: TriangleAlert,
  };
  protected readonly maxNameLength = MAX_API_KEY_NAME_LENGTH;
  protected readonly placeholder = KEY_PLACEHOLDER;
  protected readonly resourceTemplate = DIAGRAM_URI_TEMPLATE;
  /** The address agents connect to: this very site, plus /mcp. */
  protected readonly mcpUrl = `${window.location.origin}${MCP_PATH}`;

  protected readonly readTools = MCP_TOOLS.filter(
    (tool) => tool.scope === 'diagrams:read',
  );
  protected readonly writeTools = MCP_TOOLS.filter(
    (tool) => tool.scope === 'diagrams:write',
  );
  protected readonly shareTools = MCP_TOOLS.filter(
    (tool) => tool.scope === 'diagrams:share',
  );
  protected readonly prompts = MCP_PROMPTS;
  protected readonly examples = [
    msg('Draw a sequence diagram of our login flow in Freagram.'),
    msg('Find my checkout diagram in Freagram and add a refund path to it.'),
    msg(
      'Render the “Architecture” diagram from Freagram and tell me what is missing.',
    ),
  ];

  // --- The key ---------------------------------------------------------------------
  protected readonly name = signal('Claude Code');
  protected readonly access = signal<Access>('read-write');

  /** From the select, which only knows strings. */
  protected setAccess(value: string): void {
    this.access.set(
      value === 'read' || value === 'share' ? value : 'read-write',
    );
  }
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  /** A key created on this page: held in memory only, until it is forgotten. */
  protected readonly key = signal<CreatedApiKeyDto | null>(null);

  // --- The snippets ----------------------------------------------------------------
  protected readonly setups = computed(() =>
    clientSetups(this.mcpUrl, this.key()?.key ?? KEY_PLACEHOLDER),
  );
  protected readonly selected = signal('claude-code');
  protected readonly setup = computed(
    () =>
      this.setups().find((candidate) => candidate.id === this.selected()) ??
      this.setups()[0],
  );
  /** What was copied last, for the button's "Copied" feedback. */
  protected readonly copied = signal<string | null>(null);

  protected async createKey(event: Event): Promise<void> {
    event.preventDefault();
    if (this.creating()) return;
    const name = this.name().trim();
    if (!name) {
      this.createError.set(
        'Give the key a name, so you can recognise it later.',
      );
      return;
    }
    this.creating.set(true);
    this.createError.set(null);
    try {
      this.key.set(
        await this.api.create({ name, scopes: ACCESS_SCOPES[this.access()] }),
      );
      this.toasts.success(msg('Key created and filled in below'));
    } catch (error) {
      this.createError.set(
        apiErrorMessage(error, msg('Could not create the key.')),
      );
    } finally {
      this.creating.set(false);
    }
  }

  /** Takes the key off the page again. (It keeps working.) */
  protected forgetKey(): void {
    this.key.set(null);
  }

  protected async copy(id: string, text: string, done: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(id);
      this.toasts.success(done);
      setTimeout(() => {
        if (this.copied() === id) this.copied.set(null);
      }, COPIED_FEEDBACK_MS);
    } catch {
      this.toasts.error(
        msg('Could not copy. Select the text and copy it by hand.'),
      );
    }
  }

  /** Arrow keys move between the client tabs, as in any tab list. */
  protected onTabKey(event: KeyboardEvent): void {
    const ids = this.setups().map((candidate) => candidate.id);
    const current = ids.indexOf(this.selected());
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % ids.length
        : event.key === 'ArrowLeft'
          ? (current - 1 + ids.length) % ids.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? ids.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    this.selected.set(ids[next]);
    // The handler sits on each tab; its siblings are the other tabs.
    const tabs = (
      event.currentTarget as HTMLElement
    ).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]');
    tabs?.[next]?.focus();
  }
}
