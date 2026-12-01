import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import type { DiagramVersionSummaryDto } from '@freagram/shared';
import { apiErrorMessage } from '../../core/api/api-error';
import { DiagramsApi } from '../../core/api/diagrams.api';
import { ToastService } from '../../core/ui/toast';
import { EditorStore } from './editor.store';
import { msg } from '../../core/i18n/i18n.service';

const PAGE_SIZE = 30;

/** The version-history panel: list, preview, restore. */
@Injectable()
export class HistoryStore {
  private readonly api = inject(DiagramsApi);
  private readonly editor = inject(EditorStore);
  private readonly toasts = inject(ToastService);

  readonly open = signal(false);
  readonly items = signal<DiagramVersionSummaryDto[]>([]);
  readonly total = signal(0);
  readonly status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly loadingMore = signal(false);
  readonly restoring = signal(false);
  /** The entry being fetched for preview. */
  readonly opening = signal<string | null>(null);

  readonly hasMore = computed(() => this.items().length < this.total());
  readonly previewedId = computed(() => this.editor.preview()?.id ?? null);

  private page = 1;
  /** `<diagram id>:<version>` the list was last fetched for. */
  private listed: string | null = null;

  constructor() {
    // A save, a restore or "load their version" while the panel is open adds
    // to the history: keep the list in step with the diagram.
    effect(() => {
      const diagram = this.editor.diagram();
      if (!diagram || !this.open()) return;
      const key = listKey(diagram);
      untracked(() => {
        if (this.listed === null || this.listed === key) return;
        const sameDiagram = this.listed.startsWith(`${diagram.id}:`);
        void this.reload({ quiet: sameDiagram });
      });
    });
  }

  async toggle(): Promise<void> {
    if (this.open()) this.close();
    else await this.show();
  }

  async show(): Promise<void> {
    this.open.set(true);
    // Pending edits belong in the history before it is listed.
    await this.editor.save();
    await this.reload();
  }

  close(): void {
    this.open.set(false);
    this.exitPreview();
  }

  /**
   * Fetches the newest entries. A quiet reload keeps what is on screen (and
   * any older pages already loaded) and only brings the top up to date.
   */
  async reload(options: { quiet?: boolean } = {}): Promise<void> {
    const diagram = this.editor.diagram();
    if (!diagram) return;
    const key = listKey(diagram);
    const quiet = options.quiet === true && this.status() === 'ready';
    this.listed = key;
    if (!quiet) this.status.set('loading');
    try {
      const result = await this.api.listVersions(diagram.id, 1, PAGE_SIZE);
      // A newer reload was started meanwhile: its answer is the one to show.
      if (this.listed !== key) return;
      if (quiet) {
        const fresh = new Set(result.items.map((item) => item.id));
        this.items.update((items) => [
          ...result.items,
          ...items
            .filter((item) => !fresh.has(item.id))
            .map((item) =>
              item.isCurrent ? { ...item, isCurrent: false } : item,
            ),
        ]);
      } else {
        this.page = 1;
        this.items.set(result.items);
      }
      this.total.set(result.total);
      this.status.set('ready');
    } catch {
      if (this.listed === key && !quiet) this.status.set('error');
    }
  }

  async loadMore(): Promise<void> {
    const id = this.editor.diagram()?.id;
    if (!id || this.loadingMore() || !this.hasMore()) return;
    this.loadingMore.set(true);
    try {
      const result = await this.api.listVersions(id, this.page + 1, PAGE_SIZE);
      this.page += 1;
      const known = new Set(this.items().map((item) => item.id));
      this.items.update((items) => [
        ...items,
        ...result.items.filter((item) => !known.has(item.id)),
      ]);
      this.total.set(result.total);
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not load older versions.')),
      );
    } finally {
      this.loadingMore.set(false);
    }
  }

  /** Shows a past version on the canvas and in the (read-only) editor. */
  async preview(entry: DiagramVersionSummaryDto): Promise<void> {
    const id = this.editor.diagram()?.id;
    if (!id) return;
    // The current entry is what is already on screen.
    if (entry.isCurrent) {
      this.exitPreview();
      return;
    }
    this.opening.set(entry.id);
    try {
      this.editor.showPreview(await this.api.getVersion(id, entry.id));
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not open that version.')),
      );
    } finally {
      this.opening.set(null);
    }
  }

  exitPreview(): void {
    if (this.editor.preview()) this.editor.showPreview(null);
  }

  /** Makes the previewed version the current one. */
  async restore(): Promise<void> {
    const id = this.editor.diagram()?.id;
    const version = this.editor.preview();
    if (!id || !version || this.restoring()) return;
    this.restoring.set(true);
    try {
      this.editor.adoptServerState(
        await this.api.restoreVersion(id, version.id),
      );
      this.toasts.success(msg('Version restored'));
      await this.reload();
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not restore that version.')),
      );
    } finally {
      this.restoring.set(false);
    }
  }
}

function listKey(diagram: { id: string; version: number }): string {
  return `${diagram.id}:${diagram.version}`;
}
