import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { FolderDto } from '@freagram/shared';
import { Folder, House } from 'lucide';
import { firstValueFrom } from 'rxjs';
import { Icon } from '../../core/ui/icon';
import { buildFolderTree, flattenTree } from './folder-tree';
import { focusOrigin } from '../../core/ui/dialog-focus';
import { I18n } from '../../core/i18n/i18n.service';

export interface FolderPickerOptions {
  title: string;
  confirmLabel: string;
  folders: readonly FolderDto[];
  /** Where the item is now (pre-selected; choosing it again is a no-op). */
  current: string | null;
  /** Folders that cannot be chosen (e.g. a folder's own subtree). */
  disabledIds?: ReadonlySet<string>;
}

/** `null` means the top level. */
export type FolderChoice = { folderId: string | null };

@Component({
  selector: 'fg-folder-picker-dialog',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="fg-dialog" (submit)="submit($event)">
      <div class="fg-dialog__header">
        <h2 class="fg-dialog__title" id="picker-title">{{ t(data.title) }}</h2>
      </div>
      <div class="fg-dialog__body">
        <fieldset class="options">
          <legend class="fg-visually-hidden">{{ t('Destination') }}</legend>
          <label class="option" [class.is-selected]="selected() === null">
            <input
              type="radio"
              name="destination"
              class="option__input"
              [checked]="selected() === null"
              (change)="selected.set(null)"
            />
            <fg-icon [icon]="icons.home" />
            <span>{{ t('Top level') }}</span>
          </label>
          @for (node of nodes; track node.folder.id) {
            <label
              class="option"
              [class.is-selected]="selected() === node.folder.id"
              [class.is-disabled]="isDisabled(node.folder.id)"
              [style.padding-inline-start.rem]="0.75 + (node.depth + 1) * 1.25"
            >
              <input
                type="radio"
                name="destination"
                class="option__input"
                [checked]="selected() === node.folder.id"
                [disabled]="isDisabled(node.folder.id)"
                (change)="selected.set(node.folder.id)"
              />
              <fg-icon [icon]="icons.folder" />
              <span>{{ node.folder.name }}</span>
            </label>
          }
        </fieldset>
      </div>
      <div class="fg-dialog__footer">
        <button type="button" class="fg-btn" (click)="ref.close()">
          {{ t('Cancel') }}
        </button>
        <button
          type="submit"
          class="fg-btn fg-btn--primary"
          [disabled]="!changed()"
        >
          {{ t(data.confirmLabel) }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .options {
      display: grid;
      gap: 2px;
      max-height: 22rem;
      margin: 0;
      padding: 0;
      border: 0;
      overflow-y: auto;
    }

    .option {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      min-height: var(--fg-control-height);
      padding: 0 var(--fg-space-3);
      border-radius: var(--fg-radius-md);
      color: var(--fg-text);
      cursor: pointer;

      &:hover {
        background: var(--fg-surface-2);
      }

      &.is-selected {
        background: var(--fg-primary-soft);
        font-weight: 600;
      }

      &.is-disabled {
        color: var(--fg-text-subtle);
        cursor: not-allowed;

        &:hover {
          background: none;
        }
      }

      &:has(:focus-visible) {
        outline: 2px solid var(--fg-focus-ring);
        outline-offset: -2px;
      }
    }

    // The real radio covers the row; the row itself is the visual.
    .option__input {
      position: absolute;
      inset: 0;
      z-index: 1;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: inherit;
    }
  `,
})
export class FolderPickerDialog {
  protected readonly t = inject(I18n).t;
  protected readonly data = inject<FolderPickerOptions>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<FolderChoice>>(DialogRef);
  protected readonly icons = { home: House, folder: Folder };

  protected readonly nodes = flattenTree(buildFolderTree(this.data.folders));
  protected readonly selected = signal<string | null>(this.data.current);
  protected readonly changed = computed(
    () => this.selected() !== this.data.current,
  );

  protected isDisabled(folderId: string): boolean {
    return this.data.disabledIds?.has(folderId) ?? false;
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.changed()) this.ref.close({ folderId: this.selected() });
  }
}

@Injectable({ providedIn: 'root' })
export class FolderPickerService {
  private readonly dialog = inject(Dialog);

  /** Resolves to the chosen destination, or undefined if cancelled. */
  async pick(options: FolderPickerOptions): Promise<FolderChoice | undefined> {
    const ref = this.dialog.open<FolderChoice>(FolderPickerDialog, {
      data: options,
      backdropClass: 'fg-dialog-backdrop',
      panelClass: 'fg-dialog-panel',
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'picker-title',
    });
    return firstValueFrom(ref.closed);
  }
}
