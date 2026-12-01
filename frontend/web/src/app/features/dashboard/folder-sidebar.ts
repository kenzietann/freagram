import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { FolderDto } from '@freagram/shared';
import {
  ChevronRight,
  Ellipsis,
  Folder,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  Pencil,
  Plus,
  Star,
  Trash2,
  Users,
} from 'lucide';
import { Icon } from '../../core/ui/icon';
import { DIAGRAM_DRAG_TYPE, DashboardStore } from './dashboard.store';
import { I18n } from '../../core/i18n/i18n.service';

@Component({
  selector: 'fg-folder-sidebar',
  imports: [
    RouterLink,
    RouterLinkActive,
    NgTemplateOutlet,
    Icon,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './folder-sidebar.html',
  styleUrl: './folder-sidebar.scss',
})
export class FolderSidebar {
  protected readonly t = inject(I18n).t;
  protected readonly store = inject(DashboardStore);

  protected readonly icons = {
    plus: Plus,
    all: LayoutGrid,
    star: Star,
    shared: Users,
    trash: Trash2,
    folder: Folder,
    chevron: ChevronRight,
    more: Ellipsis,
    newFolder: FolderPlus,
    rename: Pencil,
    move: FolderInput,
  };

  /** Folders whose children are shown. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  /** On a narrow screen: whether the folder tree is unfolded. */
  protected readonly foldersOpen = signal(false);
  /** Folder currently hovered with a dragged diagram. */
  protected readonly dropTarget = signal<string | null>(null);

  constructor() {
    // Keep the folder being viewed visible: open everything above it.
    effect(() => {
      const path = this.store.breadcrumbs();
      if (path.length === 0) return;
      this.expanded.update((current) => {
        const next = new Set(current);
        for (const folder of path.slice(0, -1)) next.add(folder.id);
        return next;
      });
    });
  }

  protected toggle(folderId: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }

  protected newSubfolder(folder: FolderDto): void {
    this.expanded.update((current) => new Set(current).add(folder.id));
    void this.store.newFolder(folder.id);
  }

  // --- Dropping a dragged diagram card on a folder -----------------------------
  protected onDragOver(event: DragEvent, folderId: string): void {
    if (!event.dataTransfer?.types.includes(DIAGRAM_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    this.dropTarget.set(folderId);
  }

  protected onDragLeave(folderId: string): void {
    if (this.dropTarget() === folderId) this.dropTarget.set(null);
  }

  protected onDrop(event: DragEvent, folderId: string): void {
    const diagramId = event.dataTransfer?.getData(DIAGRAM_DRAG_TYPE);
    this.dropTarget.set(null);
    if (!diagramId) return;
    event.preventDefault();
    void this.store.moveDiagram(diagramId, folderId);
  }
}
