import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  type DiagramParts,
  type FlowModel,
  partCode,
} from '@freagram/diagram-edit';
import {
  type DiagramDto,
  type FolderDto,
  MAX_FOLDER_NAME_LENGTH,
  MAX_TITLE_LENGTH,
} from '@freagram/shared';
import { apiErrorMessage } from '../../../core/api/api-error';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { FoldersApi } from '../../../core/api/folders.api';
import { I18n, msg } from '../../../core/i18n/i18n.service';
import { ConfirmService } from '../../../core/ui/confirm-dialog';
import { ToastService } from '../../../core/ui/toast';

/** Tries "Name", then "Name (2)" … when a folder of that name exists. */
const NAME_ATTEMPTS = 20;

/**
 * Makes a diagram of each part of a big flowchart, in a new folder named
 * after it. They are copies: the diagram itself stays as it is, and later
 * edits to either are not carried over to the other.
 */
@Injectable({ providedIn: 'root' })
export class PartsSplitter {
  private readonly t = inject(I18n).t;
  private readonly diagrams = inject(DiagramsApi);
  private readonly folders = inject(FoldersApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  /** True once the folder is made (whether or not every part made it). */
  async split(
    diagram: DiagramDto,
    model: FlowModel,
    parts: DiagramParts,
  ): Promise<boolean> {
    const list = parts.parts;
    if (list.length === 0) return false;
    const confirmed = await this.confirm.confirm({
      title: msg('Split into a folder'),
      message: this.t(
        'Make a diagram of each of the {n} parts, in a new folder “{folder}”? They are copies: “{title}” stays as it is.',
        { n: list.length, folder: diagram.title, title: diagram.title },
      ),
      confirmLabel: msg('Split'),
    });
    if (!confirmed) return false;

    let folder: FolderDto;
    try {
      folder = await this.makeFolder(diagram.title);
    } catch (error) {
      this.toasts.error(
        apiErrorMessage(error, msg('Could not create the folder.')),
      );
      return false;
    }

    const width = String(list.length).length;
    let failed = 0;
    // One after another, the last first: listed by when they were made,
    // newest first (as the dashboard does), they read in order.
    for (const [index, part] of [...list.entries()].reverse()) {
      const code = partCode(model, part.id);
      if (!code) {
        failed++;
        continue;
      }
      const number = String(index + 1).padStart(width, '0');
      try {
        await this.diagrams.create({
          title: `${number} · ${part.title}`.slice(0, MAX_TITLE_LENGTH),
          code,
          folderId: folder.id,
          theme: diagram.theme,
          layout: diagram.layout,
        });
      } catch {
        failed++;
      }
    }

    const open = {
      label: msg('Open the folder'),
      run: () => void this.router.navigate(['/folder', folder.id]),
    };
    if (failed === 0) {
      this.toasts.success(
        this.t('{n} parts are now diagrams in “{folder}”', {
          n: list.length,
          folder: folder.name,
        }),
        { action: open },
      );
    } else {
      this.toasts.error(
        this.t('{failed} of {n} parts could not be made into diagrams', {
          failed,
          n: list.length,
        }),
        { action: open },
      );
    }
    return true;
  }

  private async makeFolder(title: string): Promise<FolderDto> {
    const base = title.trim().slice(0, MAX_FOLDER_NAME_LENGTH - 5) || 'Parts';
    for (let attempt = 1; ; attempt++) {
      const name = attempt === 1 ? base : `${base} (${attempt})`;
      try {
        return await this.folders.create({ name });
      } catch (error) {
        const taken =
          error instanceof HttpErrorResponse && error.status === 409;
        if (!taken || attempt >= NAME_ATTEMPTS) throw error;
      }
    }
  }
}
