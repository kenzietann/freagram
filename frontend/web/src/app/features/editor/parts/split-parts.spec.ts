import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { flowParts, parseFlowchart } from '@freagram/diagram-edit';
import type { CreateDiagramDto, DiagramDto } from '@freagram/shared';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { FoldersApi } from '../../../core/api/folders.api';
import { ConfirmService } from '../../../core/ui/confirm-dialog';
import { ToastService } from '../../../core/ui/toast';
import { PartsSplitter } from './split-parts';

const CODE = [
  'flowchart LR',
  '  subgraph web[Web]',
  '    a[Browser]',
  '  end',
  '  subgraph api[API]',
  '    b[Nest]',
  '  end',
  '  a --> b',
].join('\n');

const diagram = {
  id: 'd1',
  title: 'Infra',
  theme: 'forest',
  layout: 'elk',
} as DiagramDto;

describe('PartsSplitter', () => {
  function setup(confirmed = true, taken = 0) {
    const created: CreateDiagramDto[] = [];
    const names: string[] = [];
    const toasts = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ConfirmService,
          useValue: { confirm: async () => confirmed },
        },
        { provide: ToastService, useValue: toasts },
        {
          provide: FoldersApi,
          useValue: {
            create: async ({ name }: { name: string }) => {
              names.push(name);
              if (names.length <= taken)
                throw new HttpErrorResponse({ status: 409 });
              return { id: 'f9', name };
            },
          },
        },
        {
          provide: DiagramsApi,
          useValue: {
            create: async (body: CreateDiagramDto) => {
              created.push(body);
              return {};
            },
          },
        },
      ],
    });
    return { splitter: TestBed.inject(PartsSplitter), created, names, toasts };
  }

  const parsed = parseFlowchart(CODE);
  if (!parsed) throw new Error('not a flowchart');
  const model = parsed;
  const parts = flowParts(model);

  it('makes a numbered diagram of each part in a folder named after it', async () => {
    const { splitter, created, names, toasts } = setup();
    expect(await splitter.split(diagram, model, parts)).toBe(true);
    expect(names).toEqual(['Infra']);
    // The last first, so that newest first they read in order.
    expect(created.map((body) => body.title)).toEqual(['2 · API', '1 · Web']);
    expect(created.every((body) => body.folderId === 'f9')).toBe(true);
    expect(created[1].theme).toBe('forest');
    expect(created[1].layout).toBe('elk');
    // The part on its own, with what it joins drawn as outside it.
    expect(created[1].code).toContain('subgraph web');
    expect(created[1].code).not.toContain('subgraph api');
    expect(toasts.success).toHaveBeenCalled();
  });

  it('picks another folder name when that one is taken', async () => {
    const { splitter, names } = setup(true, 2);
    await splitter.split(diagram, model, parts);
    expect(names).toEqual(['Infra', 'Infra (2)', 'Infra (3)']);
  });

  it('does nothing unless confirmed', async () => {
    const { splitter, created, names } = setup(false);
    expect(await splitter.split(diagram, model, parts)).toBe(false);
    expect(names).toEqual([]);
    expect(created).toEqual([]);
  });
});
