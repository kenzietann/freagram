import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  type ExportRequest,
  type ExportResult,
  ExportService,
} from '../../core/export/export.service';
import { ToastService } from '../../core/ui/toast';
import { ExportDialog, type ExportDialogData } from './export-dialog';
import { aRender } from './testing';

class FakeExporter {
  readonly requests: ExportRequest[] = [];
  readonly downloads: ExportResult[] = [];
  failWith: Error | null = null;
  note: string | null = null;

  async export(request: ExportRequest): Promise<ExportResult> {
    this.requests.push(request);
    if (this.failWith) throw this.failWith;
    return {
      fileName: `checkout-flow.${request.format}`,
      blob: new Blob(['x']),
      width: 1,
      height: 1,
      note: this.note,
    };
  }

  download(result: ExportResult): void {
    this.downloads.push(result);
  }
}

describe('ExportDialog', () => {
  let fixture: ComponentFixture<ExportDialog>;
  let element: HTMLElement;
  let exporter: FakeExporter;
  let closed: number;

  const data = (
    overrides: Partial<ExportDialogData> = {},
  ): ExportDialogData => ({
    title: 'Checkout flow',
    code: 'flowchart TD\n  A --> B\n',
    style: { theme: 'default', layout: 'elk' },
    // 400 × 200, plus a 16 px margin on every side.
    rendered: aRender(),
    format: 'png',
    ...overrides,
  });

  async function open(overrides: Partial<ExportDialogData> = {}) {
    exporter = new FakeExporter();
    closed = 0;
    await TestBed.configureTestingModule({
      imports: [ExportDialog],
      providers: [
        { provide: DIALOG_DATA, useValue: data(overrides) },
        { provide: DialogRef, useValue: { close: () => closed++ } },
        { provide: ExportService, useValue: exporter },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ExportDialog);
    element = fixture.nativeElement as HTMLElement;
    await settle();
  }

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const choose = async (name: string, value: string) => {
    const input = element.querySelector<HTMLInputElement>(
      `input[name="${name}"][value="${value}"]`,
    );
    if (!input) throw new Error(`no ${name}=${value}`);
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  const submit = async () => {
    element.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle();
  };
  const legends = () =>
    [...element.querySelectorAll('legend')].map((legend) =>
      legend.textContent?.trim(),
    );

  it('opens on the requested format with sensible defaults', async () => {
    await open();
    expect(
      element.querySelector<HTMLInputElement>(
        'input[name="export-format"]:checked',
      )?.value,
    ).toBe('png');
    expect(legends()).toEqual(['Format', 'Resolution', 'Background']);
    // 2× by default: (400 + 32) × 2 by (200 + 32) × 2.
    expect(element.querySelector('.group__note')?.textContent).toContain(
      '864 × 464 pixels',
    );
  });

  it('shows the pixel size for each resolution', async () => {
    await open();
    await choose('export-scale', '1');
    expect(element.querySelector('.group__note')?.textContent).toContain(
      '432 × 232 pixels',
    );
    await choose('export-scale', '4');
    expect(element.querySelector('.group__note')?.textContent).toContain(
      '1728 × 928 pixels',
    );
  });

  it('says so when a huge diagram cannot be exported at the chosen scale', async () => {
    await open({ rendered: { ...aRender(), width: 12_000, height: 900 } });
    await choose('export-scale', '4');
    expect(element.querySelector('.group__note')?.textContent).toContain(
      'largest size a browser can produce',
    );
  });

  it('only offers the options that apply to the format', async () => {
    await open();
    await choose('export-format', 'svg');
    expect(legends()).toEqual(['Format', 'Background']);
    expect(element.querySelector('.check')?.textContent).toContain(
      'Portable text',
    );

    await choose('export-format', 'pdf');
    expect(legends()).toEqual(['Format']);
    expect(element.querySelector('.check')).toBeNull();
    expect(element.textContent).toContain('432 × 232 px');
  });

  it('exports with the chosen options and starts the download', async () => {
    await open();
    await choose('export-scale', '4');
    await choose('export-background', 'solid');
    await submit();

    expect(exporter.requests).toHaveLength(1);
    expect(exporter.requests[0]).toMatchObject({
      title: 'Checkout flow',
      format: 'png',
      scale: 4,
      background: 'solid',
      portableText: false,
    });
    expect(exporter.downloads.map((download) => download.fileName)).toEqual([
      'checkout-flow.png',
    ]);
    expect(closed).toBe(1);
  });

  it('passes the portable-text choice for SVG', async () => {
    await open({ format: 'svg' });
    const checkbox = element.querySelector<HTMLInputElement>('.check input');
    if (!checkbox) throw new Error('no checkbox');
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    await settle();
    await submit();
    expect(exporter.requests[0]).toMatchObject({
      format: 'svg',
      portableText: true,
    });
  });

  it('tells the user about a reduced scale', async () => {
    await open();
    exporter.note = 'It was exported at 1.36×.';
    const success = vi.spyOn(TestBed.inject(ToastService), 'success');
    await submit();
    expect(success).toHaveBeenCalledWith(
      'Saved checkout-flow.png. It was exported at 1.36×.',
    );
  });

  it('shows a failure and stays open so the user can try again', async () => {
    await open();
    exporter.failWith = new Error(
      'The diagram could not be rendered for export: Parse error',
    );
    await submit();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Parse error',
    );
    expect(exporter.downloads).toHaveLength(0);
    expect(closed).toBe(0);

    exporter.failWith = null;
    await submit();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(closed).toBe(1);
  });
});
