import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { DiagramStyle } from '@freagram/shared';
import { Download, X } from 'lucide';
import {
  type ExportBackground,
  type ExportFormat,
  ExportService,
  PNG_SCALES,
  type PngScale,
} from '../../core/export/export.service';
import { effectiveScale, exportSize } from '@freagram/diagram-render';
import type { RenderedDiagram } from '../../core/mermaid/mermaid-renderer';
import { Icon } from '../../core/ui/icon';
import { ToastService } from '../../core/ui/toast';
import { focusOrigin } from '../../core/ui/dialog-focus';
import { I18n, msg } from '../../core/i18n/i18n.service';

export interface ExportDialogData {
  title: string;
  code: string;
  style: DiagramStyle;
  rendered: RenderedDiagram;
  format: ExportFormat;
}

const FORMATS: ReadonlyArray<{
  value: ExportFormat;
  label: string;
  hint: string;
}> = [
  {
    value: 'svg',
    label: msg('SVG'),
    hint: msg('Vector. Stays sharp at any size.'),
  },
  { value: 'png', label: msg('PNG'), hint: msg('Image. Works everywhere.') },
  {
    value: 'pdf',
    label: msg('PDF'),
    hint: msg('One page, the size of the diagram.'),
  },
];

@Component({
  selector: 'fg-export-dialog',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './export-dialog.html',
  styleUrl: './export-dialog.scss',
})
export class ExportDialog {
  protected readonly t = inject(I18n).t;
  protected readonly data = inject<ExportDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly exporter = inject(ExportService);
  private readonly toasts = inject(ToastService);

  protected readonly icons = { close: X, download: Download };
  protected readonly formats = FORMATS;
  protected readonly scales = PNG_SCALES;

  protected readonly format = signal<ExportFormat>(this.data.format);
  protected readonly scale = signal<PngScale>(2);
  protected readonly background = signal<ExportBackground>('transparent');
  protected readonly portableText = signal(false);
  protected readonly working = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Size of the exported drawing, including its margin. */
  private readonly size = exportSize(this.data.rendered);

  /** What the PNG will measure, and whether the scale had to be reduced. */
  protected readonly pixels = computed(() => {
    const requested = this.scale();
    const actual = effectiveScale(this.size.width, this.size.height, requested);
    return {
      width: Math.round(this.size.width * actual),
      height: Math.round(this.size.height * actual),
      reduced: actual < requested,
    };
  });
  protected readonly drawingSize = `${this.size.width} × ${this.size.height}`;

  protected async download(): Promise<void> {
    if (this.working()) return;
    this.working.set(true);
    this.error.set(null);
    try {
      const result = await this.exporter.export({
        title: this.data.title,
        code: this.data.code,
        style: this.data.style,
        rendered: this.data.rendered,
        format: this.format(),
        background: this.background(),
        scale: this.scale(),
        portableText: this.portableText(),
      });
      this.exporter.download(result);
      this.toasts.success(
        result.note
          ? `Saved ${result.fileName}. ${result.note}`
          : `Saved ${result.fileName}`,
      );
      this.ref.close();
    } catch (error) {
      this.error.set(
        error instanceof Error && error.message
          ? error.message
          : 'The export failed. Please try again.',
      );
    } finally {
      this.working.set(false);
    }
  }
}

@Injectable({ providedIn: 'root' })
export class ExportDialogService {
  private readonly dialog = inject(Dialog);

  open(data: ExportDialogData): void {
    this.dialog.open<void>(ExportDialog, {
      data,
      backdropClass: 'fg-dialog-backdrop',
      panelClass: 'fg-dialog-panel',
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'export-title',
    });
  }
}
