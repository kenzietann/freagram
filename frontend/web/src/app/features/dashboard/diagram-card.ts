import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  DIAGRAM_KIND_LABELS,
  type DiagramSummaryDto,
  TRASH_RETENTION_DAYS,
} from '@freagram/shared';
import {
  Copy,
  Ellipsis,
  ExternalLink,
  Folder,
  FolderInput,
  Pencil,
  RotateCcw,
  Star,
  Trash2,
  UserMinus,
} from 'lucide';
import { Icon } from '../../core/ui/icon';
import { KIND_ICONS } from '../../core/ui/kind-icon';
import { TimeAgoPipe } from '../../core/ui/time-ago.pipe';
import {
  DIAGRAM_DRAG_TYPE,
  type DashboardLayout,
  DashboardStore,
} from './dashboard.store';
import { I18n, msg } from '../../core/i18n/i18n.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** One diagram in the dashboard, as a card (grid) or a row (list). */
@Component({
  selector: 'fg-diagram-card',
  imports: [
    RouterLink,
    Icon,
    TimeAgoPipe,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-list]': 'layout() === "list"',
    '[class.is-trashed]': 'trashed()',
    '[class.is-shared]': 'shared()',
    // Only the owner files a diagram into folders.
    '[attr.draggable]': 'trashed() || shared() ? null : "true"',
    '(dragstart)': 'onDragStart($event)',
  },
  templateUrl: './diagram-card.html',
  styleUrl: './diagram-card.scss',
})
export class DiagramCard {
  protected readonly t = inject(I18n).t;
  readonly diagram = input.required<DiagramSummaryDto>();
  readonly layout = input<DashboardLayout>('grid');

  protected readonly store = inject(DashboardStore);
  private readonly router = inject(Router);

  protected readonly icons = {
    star: Star,
    more: Ellipsis,
    open: ExternalLink,
    rename: Pencil,
    duplicate: Copy,
    move: FolderInput,
    trash: Trash2,
    restore: RotateCcw,
    folder: Folder,
    leave: UserMinus,
  };

  /** A flowchart made of several groups: their number is on its tab. */
  protected readonly grouped = computed(() => this.diagram().parts >= 2);
  protected readonly trashed = computed(
    () => this.diagram().deletedAt !== null,
  );
  /** Someone else's diagram, shared with the user. */
  protected readonly shared = computed(() => this.diagram().role !== 'owner');
  /** What the badge on a shared diagram says the person may do. */
  protected readonly access = computed(
    () =>
      ({
        owner: '',
        editor: msg('Can edit'),
        commenter: msg('Can comment'),
        viewer: msg('View only'),
      })[this.diagram().role],
  );
  protected readonly kindIcon = computed(() => KIND_ICONS[this.diagram().kind]);
  protected readonly kindLabel = computed(
    () => DIAGRAM_KIND_LABELS[this.diagram().kind],
  );
  /** The folder it is in, unless that is the folder on show. */
  protected readonly folderName = computed(() => {
    const { folderId } = this.diagram();
    return folderId === this.store.currentFolderId()
      ? null
      : this.store.folderName(folderId);
  });
  /**
   * A picture of the diagram, drawn by the API (and cached there). The time it
   * last changed is in the address, so an edited diagram never shows an old one.
   */
  protected readonly pictureUrl = computed(() => {
    const { id, updatedAt } = this.diagram();
    const query = new URLSearchParams({
      format: 'svg',
      v: updatedAt,
    });
    return `/api/v1/diagrams/${id}/render?${query}`;
  });
  protected readonly pictureLoaded = signal(false);
  /** A diagram that cannot be drawn shows its first lines of code instead. */
  protected readonly pictureFailed = signal(false);

  constructor() {
    effect(() => {
      this.pictureUrl();
      this.pictureLoaded.set(false);
      this.pictureFailed.set(false);
    });
  }

  /** Whole days before a trashed diagram is purged. */
  protected readonly daysLeft = computed(() => {
    const deletedAt = this.diagram().deletedAt;
    if (!deletedAt) return null;
    const purgeAt =
      new Date(deletedAt).getTime() + TRASH_RETENTION_DAYS * DAY_MS;
    return Math.max(0, Math.ceil((purgeAt - Date.now()) / DAY_MS));
  });

  protected open(): void {
    void this.router.navigate(['/d', this.diagram().id]);
  }

  protected onDragStart(event: DragEvent): void {
    if (this.trashed() || this.shared() || !event.dataTransfer) return;
    event.dataTransfer.setData(DIAGRAM_DRAG_TYPE, this.diagram().id);
    event.dataTransfer.setData('text/plain', this.diagram().title);
    event.dataTransfer.effectAllowed = 'move';
  }
}
