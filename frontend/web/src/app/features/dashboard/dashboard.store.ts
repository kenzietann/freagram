import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import {
  type DiagramSortField,
  type DiagramSummaryDto,
  type FolderDto,
  type ListDiagramsQuery,
  MAX_FOLDER_NAME_LENGTH,
  MAX_TITLE_LENGTH,
  type SortOrder,
} from '@freagram/shared';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { DiagramsApi } from '../../core/api/diagrams.api';
import { FoldersApi } from '../../core/api/folders.api';
import { SharingApi } from '../../core/api/sharing.api';
import { ConfirmService } from '../../core/ui/confirm-dialog';
import { PromptService } from '../../core/ui/prompt-dialog';
import { ToastService } from '../../core/ui/toast';
import { FolderPickerService } from './folder-picker-dialog';
import { buildFolderTree, folderPath, subtreeIds } from './folder-tree';
import { TemplateGalleryService } from './template-gallery';

export type DashboardView =
  | { kind: 'all' }
  | { kind: 'favorites' }
  /** What other people shared with the user. */
  | { kind: 'shared' }
  | { kind: 'trash' }
  | { kind: 'folder'; folderId: string };

export type SortOption = `${DiagramSortField}:${SortOrder}`;
export type DashboardLayout = 'grid' | 'list';

export const SORT_OPTIONS: ReadonlyArray<{ value: SortOption; label: string }> =
  [
    { value: 'updatedAt:desc', label: 'Last edited' },
    { value: 'createdAt:desc', label: 'Newest first' },
    { value: 'createdAt:asc', label: 'Oldest first' },
    { value: 'title:asc', label: 'Title A–Z' },
    { value: 'title:desc', label: 'Title Z–A' },
  ];

const PAGE_SIZE = 60;
const SORT_KEY = 'freagram.dashboard.sort';
const LAYOUT_KEY = 'freagram.dashboard.layout';
/** MIME type used when a diagram card is dragged onto a folder. */
export const DIAGRAM_DRAG_TYPE = 'application/x-freagram-diagram';

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function readStored<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preference simply will not survive a reload.
  }
}

/**
 * State and actions of the dashboard. Provided by DashboardPage, so each visit
 * starts clean and every dashboard component shares one instance.
 */
@Injectable()
export class DashboardStore {
  private readonly diagramsApi = inject(DiagramsApi);
  private readonly foldersApi = inject(FoldersApi);
  private readonly sharingApi = inject(SharingApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly prompt = inject(PromptService);
  private readonly folderPicker = inject(FolderPickerService);
  private readonly gallery = inject(TemplateGalleryService);

  // --- What is being looked at ----------------------------------------------
  // Structural equality: re-entering the same view must not reload the list.
  readonly view = signal<DashboardView>({ kind: 'all' }, { equal: sameJson });
  readonly searchInput = signal('');
  readonly search = toSignal(
    toObservable(this.searchInput).pipe(
      debounceTime(250),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );
  readonly sort = signal<SortOption>(
    readStored(
      SORT_KEY,
      SORT_OPTIONS.map((option) => option.value),
      'updatedAt:desc',
    ),
  );
  readonly layout = signal<DashboardLayout>(
    readStored(LAYOUT_KEY, ['grid', 'list'] as const, 'grid'),
  );

  // --- Data ---------------------------------------------------------------------
  readonly folders = signal<FolderDto[]>([]);
  readonly items = signal<DiagramSummaryDto[]>([]);
  readonly total = signal(0);
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  /**
   * The list on screen is being asked for again, with another search or
   * order: it stays where it is until the new one is here.
   */
  readonly refreshing = signal(false);
  readonly loadingMore = signal(false);
  readonly creating = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly tree = computed(() => buildFolderTree(this.folders()));
  readonly foldersById = computed(
    () => new Map(this.folders().map((folder) => [folder.id, folder])),
  );
  readonly currentFolderId = computed(() => {
    const view = this.view();
    return view.kind === 'folder' ? view.folderId : null;
  });
  readonly breadcrumbs = computed(() =>
    folderPath(this.folders(), this.currentFolderId()),
  );
  /** Sub-folders of the folder being viewed, shown as tiles above its diagrams. */
  readonly subfolders = computed(() => {
    const current = this.currentFolderId();
    if (!current) return [];
    return this.folders()
      .filter((folder) => folder.parentId === current)
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      );
  });
  /**
   * What is searched for: the field, once typing has paused. Emptying the
   * field counts at once, there is nothing to wait for.
   */
  private readonly searchTerm = computed(() =>
    this.searchInput().trim() === '' ? '' : this.search().trim(),
  );
  readonly isSearching = computed(() => this.searchTerm().length > 0);
  readonly hasMore = computed(() => this.items().length < this.total());
  readonly isTrash = computed(() => this.view().kind === 'trash');
  readonly isShared = computed(() => this.view().kind === 'shared');

  private page = 1;
  private requestSequence = 0;
  /** The view the list on screen belongs to. */
  private loadedView: DashboardView | null = null;

  /** False until the page has said which view to show (see `show`). */
  private readonly started = signal(false);

  constructor() {
    void this.loadFolders();
    // Reload whenever the view, the search text or the sort order changes —
    // but not before the page has chosen a view, or every deep link would
    // first fetch "All diagrams" and throw the answer away.
    effect(() => {
      this.query();
      if (!this.started()) return;
      untracked(() => void this.reload());
    });
  }

  /** Called by the page with the view the current route asks for. */
  show(view: DashboardView): void {
    // A search belongs to the view it was typed in.
    if (this.started() && !sameJson(view, this.view())) {
      this.searchInput.set('');
    }
    this.view.set(view);
    this.started.set(true);
  }

  private readonly query = computed<ListDiagramsQuery>(
    () => {
      const view = this.view();
      const [sort, order] = this.sort().split(':') as [
        DiagramSortField,
        SortOrder,
      ];
      return {
        sort,
        order,
        search: this.searchTerm() || undefined,
        trashed: view.kind === 'trash' ? true : undefined,
        shared: view.kind === 'shared' ? true : undefined,
        favorite: view.kind === 'favorites' ? true : undefined,
        folderId: view.kind === 'folder' ? view.folderId : undefined,
      };
    },
    { equal: sameJson },
  );

  // --- Loading -------------------------------------------------------------------
  async reload(): Promise<void> {
    const sequence = ++this.requestSequence;
    const view = this.view();
    this.page = 1;
    // Another search or order in the same view: what is on screen stays
    // until the answer is here, instead of giving way to placeholders at
    // every keystroke. A different view starts empty.
    if (this.status() === 'ready' && sameJson(view, this.loadedView)) {
      this.refreshing.set(true);
    } else {
      this.status.set('loading');
    }
    try {
      const result = await this.diagramsApi.list({
        ...this.query(),
        page: 1,
        pageSize: PAGE_SIZE,
      });
      if (sequence !== this.requestSequence) return; // superseded
      this.items.set(result.items);
      this.total.set(result.total);
      this.loadedView = view;
      this.status.set('ready');
      this.errorMessage.set(null);
      this.refreshing.set(false);
    } catch (error) {
      if (sequence !== this.requestSequence) return;
      this.errorMessage.set(
        apiErrorMessage(error, 'Could not load your diagrams.'),
      );
      this.status.set('error');
      this.refreshing.set(false);
    }
  }

  async loadMore(): Promise<void> {
    if (this.loadingMore() || !this.hasMore()) return;
    const sequence = this.requestSequence;
    this.loadingMore.set(true);
    try {
      const result = await this.diagramsApi.list({
        ...this.query(),
        page: this.page + 1,
        pageSize: PAGE_SIZE,
      });
      if (sequence !== this.requestSequence) return;
      this.page += 1;
      const known = new Set(this.items().map((item) => item.id));
      this.items.update((items) => [
        ...items,
        ...result.items.filter((item) => !known.has(item.id)),
      ]);
      this.total.set(result.total);
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, 'Could not load more diagrams.'),
      );
    } finally {
      this.loadingMore.set(false);
    }
  }

  async loadFolders(): Promise<void> {
    try {
      this.folders.set(await this.foldersApi.list());
    } catch (error) {
      this.toasts.error(apiErrorMessage(error, 'Could not load your folders.'));
    }
  }

  setSort(sort: SortOption): void {
    this.sort.set(sort);
    store(SORT_KEY, sort);
  }

  setLayout(layout: DashboardLayout): void {
    this.layout.set(layout);
    store(LAYOUT_KEY, layout);
  }

  folderName(folderId: string | null): string | null {
    return folderId ? (this.foldersById().get(folderId)?.name ?? null) : null;
  }

  // --- Diagram actions -----------------------------------------------------------
  /** Opens the template gallery, creates the diagram and opens it. */
  async newDiagram(): Promise<void> {
    const choice = await this.gallery.open();
    if (!choice || this.creating()) return;
    this.creating.set(true);
    try {
      const diagram = await this.diagramsApi.create({
        folderId: this.currentFolderId(),
        ...(choice.template && {
          title: choice.template.title,
          code: choice.template.code,
        }),
      });
      await this.router.navigate(['/d', diagram.id]);
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, 'Could not create the diagram.'),
      );
    } finally {
      this.creating.set(false);
    }
  }

  async rename(diagram: DiagramSummaryDto): Promise<void> {
    const title = await this.prompt.prompt({
      title: 'Rename diagram',
      label: 'Title',
      value: diagram.title,
      confirmLabel: 'Rename',
      maxLength: MAX_TITLE_LENGTH,
    });
    if (title === null || title === diagram.title) return;
    await this.run(async () => {
      const updated = await this.diagramsApi.update(diagram.id, { title });
      this.patch(diagram.id, {
        title: updated.title,
        updatedAt: updated.updatedAt,
      });
    }, 'Could not rename the diagram.');
  }

  async toggleFavorite(diagram: DiagramSummaryDto): Promise<void> {
    const isFavorite = !diagram.isFavorite;
    this.patch(diagram.id, { isFavorite }); // optimistic
    try {
      await this.diagramsApi.update(diagram.id, { isFavorite });
      if (!isFavorite && this.view().kind === 'favorites')
        this.removeLocally(diagram.id);
    } catch (error) {
      this.patch(diagram.id, { isFavorite: !isFavorite });
      this.toasts.error(apiErrorMessage(error, 'Could not update favourites.'));
    }
  }

  async duplicate(diagram: DiagramSummaryDto): Promise<void> {
    await this.run(async () => {
      const copy = await this.diagramsApi.duplicate(diagram.id);
      if (diagram.role !== 'owner') {
        // The copy is the user's own: it is not in the list being shown.
        this.toasts.success(`Created “${copy.title}” in your diagrams`);
        return;
      }
      this.toasts.success(`Created “${copy.title}”`);
      await Promise.all([this.reload(), this.loadFolders()]);
    }, 'Could not duplicate the diagram.');
  }

  /** Gives up access to a diagram someone else shared. */
  async leave(diagram: DiagramSummaryDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: `Remove “${diagram.title}” from your list?`,
      message: `You will no longer be able to open it. ${diagram.ownerName} can share it with you again.`,
      confirmLabel: 'Remove',
    });
    if (!confirmed) return;
    await this.run(async () => {
      await this.sharingApi.leave(diagram.id);
      this.removeLocally(diagram.id);
      this.toasts.success(`“${diagram.title}” removed from your list`);
    }, 'Could not remove the diagram from your list.');
  }

  /** Asks where to, then moves. */
  async moveWithPicker(diagram: DiagramSummaryDto): Promise<void> {
    const choice = await this.folderPicker.pick({
      title: `Move “${diagram.title}”`,
      confirmLabel: 'Move here',
      folders: this.folders(),
      current: diagram.folderId,
    });
    if (choice) await this.moveDiagram(diagram.id, choice.folderId);
  }

  async moveDiagram(diagramId: string, folderId: string | null): Promise<void> {
    const diagram = this.items().find((item) => item.id === diagramId);
    if (diagram && diagram.folderId === folderId) return;
    await this.run(async () => {
      await this.diagramsApi.move(diagramId, folderId);
      const destination = this.folderName(folderId) ?? 'the top level';
      // Where it came from is known only for what is on screen.
      const back = diagram ? diagram.folderId : undefined;
      this.toasts.success(
        `Moved to ${destination}`,
        back === undefined
          ? undefined
          : {
              action: {
                label: 'Undo',
                run: () => void this.putBack(diagramId, back),
              },
            },
      );
      if (this.view().kind === 'folder') this.removeLocally(diagramId);
      else this.patch(diagramId, { folderId });
      await this.loadFolders();
    }, 'Could not move the diagram.');
  }

  /** Undoes a move: the diagram goes back to the folder it came from. */
  private async putBack(
    diagramId: string,
    folderId: string | null,
  ): Promise<void> {
    await this.run(async () => {
      await this.diagramsApi.move(diagramId, folderId);
      await Promise.all([this.reload(), this.loadFolders()]);
    }, 'Could not move the diagram back.');
  }

  async trash(diagram: DiagramSummaryDto): Promise<void> {
    await this.run(async () => {
      await this.diagramsApi.trash(diagram.id);
      this.removeLocally(diagram.id);
      this.toasts.success(`“${diagram.title}” moved to the trash`, {
        action: { label: 'Undo', run: () => void this.takeBack(diagram) },
      });
      await this.loadFolders();
    }, 'Could not move the diagram to the trash.');
  }

  /** Undoes "Move to trash": the diagram is back where it was. */
  private async takeBack(diagram: DiagramSummaryDto): Promise<void> {
    await this.run(async () => {
      await this.diagramsApi.restore(diagram.id);
      await Promise.all([this.reload(), this.loadFolders()]);
    }, 'Could not take the diagram back out of the trash.');
  }

  async restore(diagram: DiagramSummaryDto): Promise<void> {
    await this.run(async () => {
      await this.diagramsApi.restore(diagram.id);
      this.removeLocally(diagram.id);
      this.toasts.success(`“${diagram.title}” restored`);
      await this.loadFolders();
    }, 'Could not restore the diagram.');
  }

  async deletePermanently(diagram: DiagramSummaryDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: 'Delete permanently?',
      message: `“${diagram.title}” and its history will be deleted for good. This cannot be undone.`,
      confirmLabel: 'Delete permanently',
      danger: true,
    });
    if (!confirmed) return;
    await this.run(async () => {
      await this.diagramsApi.deletePermanently(diagram.id);
      this.removeLocally(diagram.id);
    }, 'Could not delete the diagram.');
  }

  async emptyTrash(): Promise<void> {
    const count = this.total();
    const confirmed = await this.confirm.confirm({
      title: 'Empty the trash?',
      message: `${count} ${count === 1 ? 'diagram' : 'diagrams'} will be deleted for good. This cannot be undone.`,
      confirmLabel: 'Empty trash',
      danger: true,
    });
    if (!confirmed) return;
    await this.run(async () => {
      await this.diagramsApi.emptyTrash();
      await this.reload();
    }, 'Could not empty the trash.');
  }

  // --- Folder actions ------------------------------------------------------------
  async newFolder(
    parentId: string | null = this.currentFolderId(),
  ): Promise<void> {
    const name = await this.prompt.prompt({
      title: parentId
        ? `New folder in “${this.folderName(parentId)}”`
        : 'New folder',
      label: 'Name',
      placeholder: 'Folder name',
      confirmLabel: 'Create folder',
      maxLength: MAX_FOLDER_NAME_LENGTH,
    });
    if (name === null) return;
    await this.run(async () => {
      await this.foldersApi.create({ name, parentId });
      await this.loadFolders();
    }, 'Could not create the folder.');
  }

  async renameFolder(folder: FolderDto): Promise<void> {
    const name = await this.prompt.prompt({
      title: 'Rename folder',
      label: 'Name',
      value: folder.name,
      confirmLabel: 'Rename',
      maxLength: MAX_FOLDER_NAME_LENGTH,
    });
    if (name === null || name === folder.name) return;
    await this.run(async () => {
      await this.foldersApi.update(folder.id, { name });
      await this.loadFolders();
    }, 'Could not rename the folder.');
  }

  async moveFolder(folder: FolderDto): Promise<void> {
    const choice = await this.folderPicker.pick({
      title: `Move “${folder.name}”`,
      confirmLabel: 'Move here',
      folders: this.folders(),
      current: folder.parentId,
      // A folder cannot live inside itself.
      disabledIds: subtreeIds(this.folders(), folder.id),
    });
    if (!choice) return;
    await this.run(async () => {
      await this.foldersApi.update(folder.id, { parentId: choice.folderId });
      await this.loadFolders();
    }, 'Could not move the folder.');
  }

  async deleteFolder(folder: FolderDto): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: `Delete “${folder.name}”?`,
      message:
        'The folder and its sub-folders will be deleted. The diagrams inside are moved to the trash, where they can be restored for 30 days.',
      confirmLabel: 'Delete folder',
      danger: true,
    });
    if (!confirmed) return;
    await this.run(async () => {
      const removed = subtreeIds(this.folders(), folder.id);
      const { trashed } = await this.foldersApi.remove(folder.id);
      this.toasts.success(
        trashed > 0
          ? `Folder deleted. ${trashed} ${trashed === 1 ? 'diagram' : 'diagrams'} moved to the trash.`
          : 'Folder deleted',
      );
      const current = this.currentFolderId();
      if (current && removed.has(current)) {
        await this.router.navigate(['/']);
      }
      await Promise.all([this.loadFolders(), this.reload()]);
    }, 'Could not delete the folder.');
  }

  // --- Helpers ---------------------------------------------------------------------
  private patch(id: string, changes: Partial<DiagramSummaryDto>): void {
    this.items.update((items) =>
      items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    );
  }

  private removeLocally(id: string): void {
    const before = this.items().length;
    this.items.update((items) => items.filter((item) => item.id !== id));
    if (this.items().length < before)
      this.total.update((total) => Math.max(0, total - 1));
  }

  private async run(
    action: () => Promise<void>,
    fallback: string,
  ): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.toasts.error(apiErrorMessage(error, fallback));
    }
  }
}
