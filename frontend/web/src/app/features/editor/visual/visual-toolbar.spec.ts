import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { ElementRef as DiagramRef } from '@freagram/diagram-edit';
import type { DiagramDto, UpdateDiagramDto } from '@freagram/shared';
import { DiagramsApi } from '../../../core/api/diagrams.api';
import { MermaidRenderer } from '../../../core/mermaid/mermaid-renderer';
import { DiagramCanvas } from '../diagram-canvas';
import { EditorStore, RENDER_DEBOUNCE_MS } from '../editor.store';
import { FakeRenderer, aDiagram, aDrawing } from '../testing';
import { VisualEditor } from './visual-editor';
import { VisualToolbar } from './visual-toolbar';

const FLOW = [
  'flowchart TD',
  '  A[Start] --> B{Ok?}',
  '  B -->|Yes| C[Done]',
  '  subgraph box [The box]',
  '    D[Inside]',
  '  end',
  '',
].join('\n');

const SEQUENCE = [
  'sequenceDiagram',
  '  participant A as Alice',
  '  actor B as Bob',
  '  A->>B: Hello',
  '',
].join('\n');

const ER = [
  'erDiagram',
  '  CUSTOMER ||--o{ ORDER : places',
  '  ORDER ||--|{ LINE_ITEM : contains',
  '  ORDER {',
  '    int id PK',
  '  }',
  '',
].join('\n');
const PLACES = 'id_entity-CUSTOMER-0_entity-ORDER-1_0';

const node = (id: string): DiagramRef => ({ type: 'node', id });
const edge = (id: string): DiagramRef => ({ type: 'edge', id });

describe('VisualToolbar', () => {
  let fixture: ComponentFixture<VisualToolbar>;
  let element: HTMLElement;
  let store: EditorStore;
  let visual: VisualEditor;
  let server: DiagramDto;
  const canvas = { keepFocus: vi.fn(), focus: vi.fn() };

  const settle = async () => {
    for (let round = 0; round < 3; round++) {
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
    }
    fixture.detectChanges();
  };

  async function opened(code = FLOW, overrides: Partial<DiagramDto> = {}) {
    server = aDiagram({ code, ...overrides });
    await store.load('d1');
    await settle();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    canvas.keepFocus.mockClear();
    const renderer = new FakeRenderer();
    renderer.outcome = (code) =>
      code.includes('oops')
        ? {
            ok: false,
            error: {
              message: 'Parse error',
              detail: 'Bad line',
              line: 7,
              column: 3,
            },
          }
        : aDrawing(code);
    TestBed.configureTestingModule({
      imports: [VisualToolbar],
      providers: [
        EditorStore,
        VisualEditor,
        {
          provide: DiagramsApi,
          useValue: {
            get: async () => ({ ...server }),
            update: async (_id: string, body: UpdateDiagramDto) => ({
              ...server,
              ...body,
            }),
          },
        },
        { provide: MermaidRenderer, useValue: renderer },
        { provide: DiagramCanvas, useValue: canvas },
      ],
    });
    store = TestBed.inject(EditorStore);
    visual = TestBed.inject(VisualEditor);
    fixture = TestBed.createComponent(VisualToolbar);
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    // (Menus are opened in an overlay at the end of the page.)
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  const tools = () =>
    [...element.querySelectorAll<HTMLButtonElement>('.bar button')].map(
      (button) => button.getAttribute('aria-label'),
    );
  const tool = (label: string) => {
    const button = element.querySelector<HTMLButtonElement>(
      `button[aria-label="${label}"]`,
    );
    if (!button) throw new Error(`no tool "${label}" in ${tools().join(', ')}`);
    return button;
  };
  const menuItems = () => [
    ...document.querySelectorAll<HTMLButtonElement>(
      '.cdk-overlay-container [role^="menuitem"]',
    ),
  ];
  const choose = async (label: string, item: string) => {
    tool(label).click();
    await settle();
    const found = menuItems().find(
      (entry) => entry.textContent?.trim() === item,
    );
    if (!found) throw new Error(`no "${item}" in the "${label}" menu`);
    found.click();
    await settle();
  };
  const select = async (...refs: DiagramRef[]) => {
    visual.select(refs);
    await settle();
  };
  const lines = () => store.code().split('\n');

  it('stays away from a diagram that cannot be edited on the canvas', async () => {
    await opened('classDiagram\n  class Animal\n');
    expect(element.querySelector('.bar')).toBeNull();
    expect(element.querySelector('.note')).toBeNull();
  });

  it('stays away from somebody who may only look', async () => {
    await opened(FLOW, { role: 'viewer' });
    expect(element.querySelector('.bar')).toBeNull();
    expect(element.querySelector('.note')).toBeNull();
  });

  it('says so when the source can only be edited as code', async () => {
    await opened('sequenceDiagram\n  A=>>B: no such arrow\n');
    expect(element.querySelector('.bar')).toBeNull();
    expect(element.querySelector('.note')?.textContent).toContain(
      'can only be edited as code',
    );
    expect(element.querySelector('.note')?.getAttribute('role')).toBe('status');
  });

  it('offers to add and to select while nothing is selected', async () => {
    await opened();
    expect(tools()).toEqual(['Add node', 'Select']);
    expect(element.querySelector('.bar')?.getAttribute('role')).toBe('toolbar');
    expect(element.querySelector('.bar')?.getAttribute('aria-label')).toBe(
      'Edit the diagram',
    );
    expect(element.querySelector('.what')).toBeNull();
  });

  it('offers what can be done to a node', async () => {
    await opened();
    await select(node('A'));
    expect(tools()).toEqual([
      'Add node',
      'Select',
      'Edit text',
      'Shape',
      'Add a connected node',
      'Connect to',
      'Group',
      'Delete',
    ]);
    expect(element.querySelector('.what')?.textContent).toBe('Node “Start”');
  });

  it('offers what can be done to an edge', async () => {
    await opened();
    await select(edge('L_B_C_0'));
    expect(tools()).toEqual([
      'Add node',
      'Select',
      'Edit text',
      'Line style',
      'Delete',
    ]);
  });

  it('offers what can be done to a group', async () => {
    await opened();
    await select({ type: 'group', id: 'box' });
    expect(tools()).toEqual([
      'Add node',
      'Select',
      'Edit text',
      'Connect to',
      'Ungroup',
      'Delete',
    ]);
  });

  it('offers what can be done to several nodes at once', async () => {
    await opened();
    await select(node('A'), node('C'));
    expect(tools()).toEqual(['Add node', 'Select', 'Group', 'Delete']);
    expect(element.querySelector('.what')?.textContent).toBe('2 selected');

    // An edge among them: that cannot go into a group.
    await select(node('A'), edge('L_A_B_0'));
    expect(tools()).toEqual(['Add node', 'Select', 'Delete']);
  });

  it('offers the tools of a sequence diagram in its own words', async () => {
    await opened(SEQUENCE);
    expect(tools()).toEqual(['Add participant', 'Select']);
    await select({ type: 'participant', id: 'B' });
    expect(tools()).toEqual([
      'Add participant',
      'Select',
      'Edit text',
      'Drawn as',
      'Connect to',
      'Delete',
    ]);
    await select({ type: 'message', id: '0' });
    expect(tools()).toContain('Line style');
    expect(tools()).not.toContain('Group');
  });

  it('offers the tools of an ER diagram in its own words', async () => {
    await opened(ER);
    expect(tools()).toEqual(['Add entity', 'Select']);
    await select(node('ORDER'));
    expect(tools()).toEqual([
      'Add entity',
      'Select',
      'Edit text',
      'Add a related entity',
      'Connect to',
      'Add attribute',
      'Delete',
    ]);
    await select({ type: 'attribute', id: 'ORDER:0' });
    expect(tools()).toEqual(['Add entity', 'Select', 'Edit text', 'Delete']);
    await select(edge(PLACES));
    expect(tools()).toEqual([
      'Add entity',
      'Select',
      'Edit text',
      'At the start',
      'At the end',
      'Line',
      'Delete',
    ]);
  });

  it('changes either end of a relationship, and its line, from menus', async () => {
    await opened(ER);
    await select(edge(PLACES));
    expect(tool('At the end').title).toBe('At the end: Zero or more');
    expect(tool('At the end').querySelector('fg-shape-icon svg')).toBeTruthy();
    tool('At the end').click();
    await settle();
    expect(
      menuItems()
        .filter((item) => item.getAttribute('aria-checked') === 'true')
        .map((item) => item.textContent?.trim()),
    ).toEqual(['Zero or more']);
    expect(menuItems()[0].querySelector('fg-shape-icon svg')).toBeTruthy();
    menuItems()
      .find((item) => item.textContent?.trim() === 'One or more')
      ?.click();
    await settle();
    expect(lines()[1]).toBe('  CUSTOMER ||--|{ ORDER : places');

    await choose('At the start', 'Zero or one');
    expect(lines()[1]).toBe('  CUSTOMER |o--|{ ORDER : places');
    await choose('Line', 'Dashed line (non-identifying)');
    expect(lines()[1]).toBe('  CUSTOMER |o..|{ ORDER : places');
    expect(visual.selected()?.ref).toEqual(edge(PLACES));
  });

  it('adds an attribute to the selected entity, ready to be typed over', async () => {
    await opened(ER);
    await select(node('ORDER'));
    tool('Add attribute').click();
    await settle();
    expect(lines().slice(3, 7)).toEqual([
      '  ORDER {',
      '    int id PK',
      '    string name',
      '  }',
    ]);
    expect(visual.editing()).toEqual({ type: 'attribute', id: 'ORDER:1' });
    expect(canvas.keepFocus).toHaveBeenCalled();
  });

  it('adds and relates entities', async () => {
    await opened(ER);
    tool('Add entity').click();
    await settle();
    expect(lines()).toContain('  New_entity["New entity"]');

    await select(node('LINE_ITEM'));
    tool('Connect to').click();
    await settle();
    menuItems()
      .find((item) => item.textContent?.trim() === 'Entity “CUSTOMER”')
      ?.click();
    await settle();
    expect(lines()).toContain('  LINE_ITEM ||--o{ CUSTOMER : "relates to"');
  });

  it('selects from a list of everything in the diagram', async () => {
    await opened();
    tool('Select').click();
    await settle();
    expect(menuItems().map((item) => item.textContent?.trim())).toEqual([
      'Node “Start”',
      'Node “Ok?”',
      'Node “Done”',
      'Node “Inside”',
      'Edge from “Start” to “Ok?”',
      'Edge “Yes” from “Ok?” to “Done”',
      'Group “The box”',
    ]);
    menuItems()[1].click();
    await settle();
    expect(visual.selected()?.name).toBe('Node “Ok?”');
  });

  it('changes the shape from a menu that marks the present one', async () => {
    await opened();
    await select(node('B'));
    tool('Shape').click();
    await settle();
    const checked = menuItems()
      .filter((item) => item.getAttribute('aria-checked') === 'true')
      .map((item) =>
        item.querySelector('.variant__label')?.textContent?.trim(),
      );
    expect(checked).toEqual(['Decision']);

    menuItems()
      .find(
        (item) =>
          item.querySelector('.variant__label')?.textContent?.trim() === 'Pill',
      )
      ?.click();
    await settle();
    expect(lines()[1]).toBe('  A[Start] --> B([Ok?])');
    expect(canvas.keepFocus).toHaveBeenCalled();
  });

  it('shows each shape as a picture, with its shortcut', async () => {
    await opened();
    await select(node('B'));
    tool('Shape').click();
    await settle();
    const pill = menuItems().find(
      (item) =>
        item.querySelector('.variant__label')?.textContent?.trim() === 'Pill',
    );
    expect(pill?.querySelector('fg-shape-icon svg')).toBeTruthy();
    expect(pill?.querySelector('fg-keys')?.textContent).toContain('3');
  });

  it('changes how a participant is drawn', async () => {
    await opened(SEQUENCE);
    await select({ type: 'participant', id: 'A' });
    await choose('Drawn as', 'Person');
    expect(lines()[1]).toBe('  actor A as Alice');
  });

  it('connects the selected element to one chosen from a list', async () => {
    await opened();
    await select(node('C'));
    tool('Connect to').click();
    await settle();
    // Nodes and groups: what an edge can go to.
    expect(menuItems().map((item) => item.textContent?.trim())).toEqual([
      'Node “Start”',
      'Node “Ok?”',
      'Node “Done”',
      'Node “Inside”',
      'Group “The box”',
    ]);
    menuItems()[0].click();
    await settle();
    expect(lines()).toContain('  C --> A');
    expect(visual.selected()?.ref).toEqual(edge('L_C_A_0'));
    expect(canvas.keepFocus).toHaveBeenCalled();
  });

  it('adds a node, on its own or connected from the selected one', async () => {
    await opened();
    tool('Add node').click();
    await settle();
    expect(lines()).toContain('  E[New node]');
    expect(canvas.keepFocus).toHaveBeenCalledTimes(1);

    await select(node('A'));
    tool('Add a connected node').click();
    await settle();
    expect(lines()).toContain('  A --> F[New node]');
  });

  it('starts typing the text of what is selected', async () => {
    await opened();
    await select(node('A'));
    tool('Edit text').click();
    expect(visual.editing()).toEqual(node('A'));
  });

  it('groups, ungroups and deletes', async () => {
    await opened();
    await select(node('A'), node('B'));
    tool('Group').click();
    await settle();
    expect(lines()).toContain('  subgraph group1 [Group]');
    visual.finishText(null);

    await select({ type: 'group', id: 'group1' });
    tool('Ungroup').click();
    await settle();
    expect(store.code()).not.toContain('group1');

    await select(node('C'));
    tool('Delete').click();
    await settle();
    expect(store.code()).not.toContain('Done');
    // Each time, the tool that was pressed may have gone with its target.
    expect(canvas.keepFocus).toHaveBeenCalledTimes(3);
    expect(tools()).toEqual(['Add node', 'Select']);
  });

  it('keeps its tools, and the focus on them, while the drawing catches up', async () => {
    await opened();
    await select(node('A'));
    document.body.appendChild(element);
    tool('Shape').focus();
    const before = tool('Shape');

    store.edit(FLOW.replace('Start', 'Begin'));
    fixture.detectChanges();
    expect(visual.state()).toBe('busy');
    expect(tool('Add node').disabled).toBe(false);
    expect(tool('Delete').disabled).toBe(false);
    // The very same button: somebody tabbing through is not thrown out.
    expect(tool('Shape')).toBe(before);
    expect(document.activeElement).toBe(before);

    // …and what a tool does is done to the code as it is by now.
    tool('Delete').click();
    await settle();
    expect(store.code()).not.toContain('Begin');
    expect(store.code()).toContain('B{Ok?}');
    element.remove();
  });

  it('holds its tools back while the code has an error', async () => {
    await opened();
    await select(node('A'));
    store.edit(`${FLOW}  oops\n`);
    await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
    await settle();
    expect(visual.state()).toBe('busy');
    expect(tool('Add node').disabled).toBe(true);
    expect(tool('Delete').disabled).toBe(true);
    // (What there is can still be picked from the list.)
    expect(tool('Select').disabled).toBe(false);

    store.edit(FLOW);
    await vi.advanceTimersByTimeAsync(RENDER_DEBOUNCE_MS + 10);
    await settle();
    expect(tool('Add node').disabled).toBe(false);
  });

  it('tells assistive technology what was done', async () => {
    await opened();
    const live = element.querySelector('[aria-live="polite"]');
    expect(live?.getAttribute('role')).toBe('status');
    await select(edge('L_A_B_0'));
    tool('Delete').click();
    await settle();
    expect(live?.textContent).toBe('Deleted');
  });

  it('names every tool, including those that show an icon only', async () => {
    await opened();
    await select(node('A'));
    for (const button of element.querySelectorAll('.bar button')) {
      expect(button.getAttribute('aria-label')).toBeTruthy();
      expect(button.getAttribute('type')).toBe('button');
    }
  });
});
