import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import {
  type DiagramError,
  type SharedDiagramDto,
  themeForMode,
  themeMeta,
} from '@freagram/shared';
import {
  ChevronDown,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  LogIn,
  Pencil,
  Spline,
  SquareArrowOutUpRight,
  TriangleAlert,
  Unlink,
} from 'lucide';
import { apiErrorMessage } from '../../core/api/api-error';
import { SharingApi } from '../../core/api/sharing.api';
import { AuthService } from '../../core/auth/auth.service';
import type { ExportFormat } from '../../core/export/export.service';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../core/mermaid/mermaid-renderer';
import { Icon } from '../../core/ui/icon';
import { Logo } from '../../core/ui/logo';
import { ThemeService } from '../../core/theme/theme.service';
import { ToastService } from '../../core/ui/toast';
import { UserMenu } from '../../layout/user-menu';
import { DiagramCanvas } from '../editor/diagram-canvas';
import { ExportDialogService } from '../editor/export-dialog';
import { I18n, msg } from '../../core/i18n/i18n.service';

/**
 * - missing:     no such link (a mistyped or truncated address)
 * - unavailable: the link existed but was revoked, expired, or its diagram
 *                is in the trash
 */
type LoadState = 'loading' | 'ready' | 'missing' | 'unavailable' | 'error';

/**
 * What a share link opens: the diagram, read-only, with pan/zoom and export.
 * Needs no account. Signed-in visitors can take it into their own workspace,
 * where an edit link lets them edit.
 */
@Component({
  selector: 'fg-shared-page',
  imports: [
    RouterLink,
    Icon,
    Logo,
    DiagramCanvas,
    UserMenu,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shared.page.html',
  styleUrl: './shared.page.scss',
})
export class SharedPage {
  protected readonly t = inject(I18n).t;
  /** From the `/s/:token` route parameter. */
  readonly token = input.required<string>();
  /** `?join=1`: the visitor signed in in order to edit — take them there. */
  readonly join = input<string>();

  protected readonly auth = inject(AuthService);
  private readonly api = inject(SharingApi);
  private readonly renderer = inject(MermaidRenderer);
  private readonly exportDialog = inject(ExportDialogService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly page = inject(ThemeService);
  private readonly documentTitle = inject(Title);

  protected readonly icons = {
    chevron: ChevronDown,
    export: Download,
    vector: Spline,
    image: ImageIcon,
    document: FileText,
    copy: Copy,
    edit: Pencil,
    open: SquareArrowOutUpRight,
    signIn: LogIn,
    warning: TriangleAlert,
    missing: LinkIcon,
    unavailable: Unlink,
  };

  protected readonly state = signal<LoadState>('loading');
  protected readonly shared = signal<SharedDiagramDto | null>(null);
  protected readonly rendered = signal<RenderedDiagram | null>(null);
  protected readonly renderError = signal<DiagramError | null>(null);
  protected readonly rendering = signal(false);
  protected readonly joining = signal(false);

  /** Drawn to match the light or dark page around it (see themeForMode). */
  private readonly displayTheme = computed(() =>
    themeForMode(
      this.shared()?.theme ?? 'default',
      this.page.resolved() === 'dark',
    ),
  );
  protected readonly theme = computed(() => themeMeta(this.displayTheme()));
  /** Where signing in should bring the visitor back to. */
  protected readonly signInParams = computed(() => ({
    returnTo: `/s/${this.token()}?join=1`,
  }));

  private loadSequence = 0;

  constructor() {
    // A shared diagram is a private document with a secret address.
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));

    effect(() => {
      const token = this.token();
      untracked(() => void this.load(token));
    });

    // The page turned light or dark: draw it again in the matching theme.
    let pageWasDark: boolean | null = null;
    effect(() => {
      const dark = this.page.resolved() === 'dark';
      const changed = pageWasDark !== null && pageWasDark !== dark;
      pageWasDark = dark;
      const shared = untracked(() => this.shared());
      if (changed && shared && untracked(() => this.state()) === 'ready') {
        untracked(() => void this.render(shared, this.loadSequence));
      }
    });
  }

  protected async load(token: string): Promise<void> {
    const sequence = ++this.loadSequence;
    this.state.set('loading');
    this.rendered.set(null);
    this.renderError.set(null);
    try {
      const shared = await this.api.open(token);
      if (sequence !== this.loadSequence) return;
      this.shared.set(shared);
      this.documentTitle.setTitle(`${shared.title} — Freagram`);
      this.state.set('ready');

      if (this.join() !== undefined && this.auth.isAuthenticated()) {
        await this.openInWorkspace();
        return;
      }
      await this.render(shared, sequence);
    } catch (error) {
      if (sequence !== this.loadSequence) return;
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.state.set(
        status === 404 ? 'missing' : status === 410 ? 'unavailable' : 'error',
      );
    }
  }

  private async render(
    shared: SharedDiagramDto,
    sequence: number,
  ): Promise<void> {
    this.rendering.set(true);
    const outcome = await this.renderer.render(shared.code, {
      theme: themeForMode(shared.theme, this.page.resolved() === 'dark'),
      layout: shared.layout,
    });
    if (sequence !== this.loadSequence) return;
    if (outcome.ok) this.rendered.set(outcome);
    else this.renderError.set(outcome.error);
    this.rendering.set(false);
  }

  /**
   * Takes the diagram into the visitor's own workspace (joining through the
   * link if they do not have access yet) and opens it in the editor.
   */
  protected async openInWorkspace(): Promise<void> {
    const shared = this.shared();
    if (!shared || this.joining()) return;
    this.joining.set(true);
    try {
      if (!shared.access) await this.api.join(this.token());
      await this.router.navigate(['/d', shared.id]);
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not open the diagram.')),
      );
      // The link may have been revoked in the meantime: show what is true.
      void this.load(this.token());
    } finally {
      this.joining.set(false);
    }
  }

  protected export(format: ExportFormat): void {
    const shared = this.shared();
    const rendered = this.rendered();
    if (!shared || !rendered) return;
    this.exportDialog.open({
      title: shared.title,
      code: shared.code,
      style: { theme: this.displayTheme(), layout: shared.layout },
      rendered,
      format,
    });
  }

  protected async copyCode(): Promise<void> {
    const shared = this.shared();
    if (!shared) return;
    try {
      await navigator.clipboard.writeText(shared.code);
      this.toasts.success(msg('Mermaid code copied'));
    } catch {
      this.toasts.error(msg('Could not copy the code.'));
    }
  }
}
