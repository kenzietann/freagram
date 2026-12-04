import {
  ChangeDetectionStrategy,
  HostListener,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import {
  ChevronRight,
  Folder,
  Inbox,
  LayoutGrid,
  LayoutList,
  Plus,
  Search,
  SearchX,
  Star,
  Trash2,
  Users,
} from 'lucide';
import { Icon } from '../../core/ui/icon';
import {
  type DashboardEntry,
  type DashboardView,
  DashboardStore,
  SORT_OPTIONS,
} from './dashboard.store';
import { DiagramCard } from './diagram-card';
import { FolderStack } from './folder-stack';
import { FolderSidebar } from './folder-sidebar';
import { Shortcuts, isTyping } from '../../core/shortcuts/shortcuts';
import { I18n, msg } from '../../core/i18n/i18n.service';

export type DashboardViewKind = DashboardView['kind'];

const VIEW_TITLES: Record<Exclude<DashboardViewKind, 'folder'>, string> = {
  all: msg('All diagrams'),
  favorites: msg('Favourites'),
  shared: msg('Shared with me'),
  trash: msg('Trash'),
};

/** The home of a signed-in user: their diagrams, folders, favourites, trash. */
@Component({
  selector: 'fg-dashboard-page',
  imports: [RouterLink, Icon, DiagramCard, FolderStack, FolderSidebar],
  providers: [DashboardStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  protected readonly t = inject(I18n).t;
  /** From the route's `data`. */
  readonly viewKind = input<DashboardViewKind>('all');
  /** From the `/folder/:folderId` route parameter. */
  readonly folderId = input<string>();

  protected readonly store = inject(DashboardStore);
  private readonly shortcuts = inject(Shortcuts);
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly icons = {
    search: Search,
    grid: LayoutGrid,
    list: LayoutList,
    plus: Plus,
    folder: Folder,
    chevron: ChevronRight,
    empty: Inbox,
    noResults: SearchX,
    star: Star,
    trash: Trash2,
    shared: Users,
  };
  protected readonly skeletons = Array.from({ length: 8 }, (_, index) => index);

  /** "New diagram" from the keyboard, when nothing else wants the key. */
  @HostListener('document:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      isTyping(event) ||
      document.querySelector('.cdk-overlay-pane') ||
      !this.shortcuts.is(event, 'newDiagram')
    )
      return;
    event.preventDefault();
    void this.store.newDiagram();
  }

  protected readonly title = computed(() => {
    const view = this.store.view();
    if (view.kind !== 'folder') return VIEW_TITLES[view.kind];
    return this.store.breadcrumbs().at(-1)?.name ?? msg('Folder');
  });

  protected readonly countLabel = computed(() => {
    const total = this.store.total();
    return this.t(total === 1 ? '{n} diagram' : '{n} diagrams', { n: total });
  });

  protected entryKey(entry: DashboardEntry): string {
    return entry.kind === 'folder'
      ? `folder:${entry.folder.id}`
      : entry.diagram.id;
  }

  /** The folder in the URL no longer exists (deleted, or a stale link). */
  protected readonly folderMissing = computed(() => {
    const view = this.store.view();
    return (
      view.kind === 'folder' &&
      this.store.folders().length > 0 &&
      !this.store.foldersById().has(view.folderId)
    );
  });

  constructor() {
    const documentTitle = inject(Title);
    // The route title cannot know a folder's name; set it once it is loaded.
    effect(() => {
      if (this.store.view().kind === 'folder') {
        documentTitle.setTitle(`${this.title()} — Freagram`);
      }
    });
    effect(() => {
      const kind = this.viewKind();
      const folderId = this.folderId();
      this.store.show(
        kind === 'folder' && folderId
          ? { kind, folderId }
          : { kind: kind === 'folder' ? 'all' : kind },
      );
    });
  }

  protected setSort(value: string): void {
    const option = SORT_OPTIONS.find((known) => known.value === value);
    if (option) this.store.setSort(option.value);
  }
}
