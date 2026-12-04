import { Dialog, type DialogRef } from '@angular/cdk/dialog';
import { Injectable, inject } from '@angular/core';
import { focusOrigin } from '../ui/dialog-focus';
import { importFresh } from '../update/fresh-import';

/** Opens the list of keyboard shortcuts (loaded the first time it is asked for). */
@Injectable({ providedIn: 'root' })
export class ShortcutsDialogService {
  private readonly dialog = inject(Dialog);
  private ref: DialogRef<unknown, unknown> | null = null;
  private opening = false;

  /** Opens the list, or closes it if it is open already. */
  async toggle(): Promise<void> {
    if (this.ref) {
      this.ref.close();
      return;
    }
    if (this.opening) return;
    this.opening = true;
    const restoreFocus = focusOrigin();
    try {
      const { ShortcutsDialog } = await importFresh(
        () => import('./shortcuts-dialog'),
      );
      const ref: DialogRef<unknown, unknown> = this.dialog.open(
        ShortcutsDialog,
        {
          backdropClass: 'fg-dialog-backdrop',
          panelClass: ['fg-dialog-panel', 'fg-dialog-panel--medium'],
          restoreFocus,
          ariaLabelledBy: 'shortcuts-title',
          ariaDescribedBy: 'shortcuts-lead',
        },
      ) as DialogRef<unknown, unknown>;
      this.ref = ref;
      ref.closed.subscribe(() => {
        if (this.ref === ref) this.ref = null;
      });
    } finally {
      this.opening = false;
    }
  }
}
