import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type CanvasPick, DiagramCanvas } from './diagram-canvas';
import { aRender } from './testing';

const DESKTOP = { width: 1000, height: 600 };
/** The size the canvas has in a test: a desktop's, unless a test says otherwise. */
let VIEWPORT = DESKTOP;

/** jsdom has no layout: give the canvas a size and a ResizeObserver. */
function installLayout() {
  class FakeResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(): void {
      this.callback(
        [{ contentRect: { ...VIEWPORT } } as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve(): void {
      /* nothing to do */
    }
    disconnect(): void {
      /* nothing to do */
    }
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    right: VIEWPORT.width,
    bottom: VIEWPORT.height,
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  // Pointer capture is not implemented in jsdom.
  HTMLElement.prototype.setPointerCapture ??= () => undefined;
  HTMLElement.prototype.releasePointerCapture ??= () => undefined;
  HTMLElement.prototype.hasPointerCapture ??= () => false;
}

describe('DiagramCanvas', () => {
  let fixture: ComponentFixture<DiagramCanvas>;
  let element: HTMLElement;

  const viewport = () =>
    element.querySelector<HTMLElement>('.viewport') as HTMLElement;
  const content = () =>
    element.querySelector<HTMLElement>('.content') as HTMLElement;
  const level = () =>
    element.querySelector('.control--level')?.textContent?.trim();
  const button = (label: string) =>
    element.querySelector<HTMLButtonElement>(
      `button[aria-label="${label}"]`,
    ) as HTMLButtonElement;
  /** translate3d(x, y, 0) scale(s) → numbers. */
  const transform = () => {
    const match =
      /translate3d\(([-\d.]+)px, ([-\d.]+)px, 0(?:px)?\) scale\(([-\d.]+)\)/.exec(
        content().style.transform,
      );
    if (!match)
      throw new Error(`unexpected transform: ${content().style.transform}`);
    return {
      x: Number(match[1]),
      y: Number(match[2]),
      scale: Number(match[3]),
    };
  };

  async function render(diagram = aRender()) {
    installLayout();
    await TestBed.configureTestingModule({
      imports: [DiagramCanvas],
    }).compileComponents();
    fixture = TestBed.createComponent(DiagramCanvas);
    fixture.componentRef.setInput('diagram', diagram);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    VIEWPORT = DESKTOP;
  });

  it('first shows a wide diagram large enough to read on a phone', async () => {
    VIEWPORT = { width: 390, height: 400 };
    await render({ ...aRender(), width: 1200, height: 200 });
    // Fitted whole it would be at 24 %: it starts at 60 %, from its start.
    expect(transform()).toEqual({ x: 24, y: 140, scale: 0.6 });
    expect(level()).toBe('60%');

    // "Fit" still shows the whole of it, and it stays that way afterwards.
    button('Fit to screen').click();
    await settle();
    expect(transform().scale).toBeCloseTo((390 - 96) / 1200, 5);
    fixture.componentRef.setInput('diagram', {
      ...aRender('again'),
      width: 1200,
      height: 200,
    });
    await settle();
    expect(transform().scale).toBeCloseTo((390 - 96) / 1200, 5);
  });

  it('fits a diagram that is readable anyway, also on a phone', async () => {
    VIEWPORT = { width: 390, height: 400 };
    await render({ ...aRender(), width: 400, height: 200 });
    expect(transform().scale).toBeCloseTo((390 - 96) / 400, 5);
  });

  it('shows the rendered diagram, fitted and centred', async () => {
    await render(); // 400 × 200 in a 1000 × 600 viewport
    expect(content().querySelector('svg')).not.toBeNull();
    // Fitting is capped at 150 % so small diagrams are not blown up.
    expect(transform()).toEqual({ x: 200, y: 150, scale: 1.5 });
    expect(level()).toBe('150%');
  });

  it('shrinks a large diagram to fit, with a margin', async () => {
    await render({ ...aRender(), width: 3000, height: 1000 });
    const { scale, x, y } = transform();
    expect(scale).toBeCloseTo((VIEWPORT.width - 96) / 3000, 5);
    expect(x).toBeCloseTo(48, 5);
    expect(y).toBeCloseTo((VIEWPORT.height - 1000 * scale) / 2, 5);
  });

  it('zooms with the buttons around the centre of the canvas', async () => {
    await render();
    button('Zoom in').click();
    await settle();
    expect(transform().scale).toBeCloseTo(1.875, 5);
    // The point in the middle of the viewport stays where it is.
    const { x, y, scale } = transform();
    expect((500 - x) / scale).toBeCloseTo((500 - 200) / 1.5, 5);
    expect((300 - y) / scale).toBeCloseTo((300 - 150) / 1.5, 5);

    button('Zoom out').click();
    button('Zoom out').click();
    await settle();
    expect(transform().scale).toBeCloseTo(1.2, 5);
  });

  it('offers actual size and fit to screen', async () => {
    await render();
    button('Actual size, 1:1').click();
    await settle();
    expect(transform()).toEqual({ x: 300, y: 200, scale: 1 });
    expect(level()).toBe('100%');

    button('Fit to screen').click();
    await settle();
    expect(transform().scale).toBe(1.5);
  });

  it('zooms towards the pointer with the wheel', async () => {
    await render();
    const before = transform();
    const event = new WheelEvent('wheel', {
      deltaY: -200,
      clientX: 100,
      clientY: 100,
      bubbles: true,
      cancelable: true,
    });
    viewport().dispatchEvent(event);
    await settle();
    const after = transform();
    expect(after.scale).toBeGreaterThan(before.scale);
    // The diagram point under the cursor has not moved.
    expect((100 - after.x) / after.scale).toBeCloseTo(
      (100 - before.x) / before.scale,
      5,
    );
    expect((100 - after.y) / after.scale).toBeCloseTo(
      (100 - before.y) / before.scale,
      5,
    );
    // The page itself must not scroll or zoom.
    expect(event.defaultPrevented).toBe(true);
  });

  it('never zooms beyond its limits', async () => {
    await render();
    for (let i = 0; i < 60; i++) button('Zoom in').click();
    await settle();
    expect(transform().scale).toBe(8);
    for (let i = 0; i < 120; i++) button('Zoom out').click();
    await settle();
    expect(transform().scale).toBe(0.01);
  });

  it('fits a diagram of hundreds of steps whole', async () => {
    // Three hundred steps in one chain: some thirty thousand pixels.
    await render({ ...aRender(), width: 900, height: 30_000 });
    const { scale, y } = transform();
    expect(scale).toBeCloseTo((VIEWPORT.height - 96) / 30_000, 6);
    expect(y).toBeCloseTo(48, 5);
    expect(level()).toBe('2%');
  });

  it('pans by dragging', async () => {
    await render();
    const before = transform();
    const pointer = (type: string, x: number, y: number) =>
      viewport().dispatchEvent(
        new MouseEvent(type, {
          clientX: x,
          clientY: y,
          button: 0,
          bubbles: true,
        }) as PointerEvent,
      );
    // jsdom has no PointerEvent constructor; the handlers only read mouse fields.
    Object.defineProperty(MouseEvent.prototype, 'pointerId', {
      value: 1,
      configurable: true,
    });
    Object.defineProperty(MouseEvent.prototype, 'pointerType', {
      value: 'mouse',
      configurable: true,
    });
    pointer('pointerdown', 300, 300);
    pointer('pointermove', 340, 275);
    pointer('pointerup', 340, 275);
    await settle();
    expect(transform()).toEqual({
      x: before.x + 40,
      y: before.y - 25,
      scale: before.scale,
    });
  });

  it('can be driven from the keyboard', async () => {
    await render();
    const key = (name: string) =>
      viewport().dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true }),
      );
    key('1');
    await settle();
    expect(transform().scale).toBe(1);
    key('+');
    await settle();
    expect(transform().scale).toBeCloseTo(1.25, 5);
    key('ArrowRight');
    key('ArrowDown');
    await settle();
    const moved = transform();
    key('0');
    await settle();
    expect(transform()).toEqual({ x: 200, y: 150, scale: 1.5 });
    expect(moved.scale).toBeCloseTo(1.25, 5);
    expect(viewport().getAttribute('tabindex')).toBe('0');
  });

  it('keeps the view the user chose when the diagram is redrawn', async () => {
    await render();
    button('Actual size, 1:1').click();
    await settle();
    fixture.componentRef.setInput('diagram', {
      ...aRender('again'),
      width: 900,
      height: 700,
    });
    await settle();
    expect(transform().scale).toBe(1);
    expect(content().querySelector('svg')?.getAttribute('data-label')).toBe(
      'again',
    );
  });

  it('keeps fitting while the view is still automatic', async () => {
    await render();
    fixture.componentRef.setInput('diagram', {
      ...aRender('bigger'),
      width: 2000,
      height: 400,
    });
    await settle();
    expect(transform().scale).toBeCloseTo((VIEWPORT.width - 96) / 2000, 5);
  });

  it('dims a stale drawing and explains an empty canvas', async () => {
    await render();
    fixture.componentRef.setInput('stale', true);
    await settle();
    expect(content().classList.contains('is-stale')).toBe(true);

    fixture.componentRef.setInput('diagram', null);
    await settle();
    expect(element.querySelector('.placeholder')?.textContent).toContain(
      'Nothing to show yet',
    );
    // The drawing is gone (what holds it stays, empty).
    expect(content().querySelector('svg')).toBeNull();
  });

  describe('clicks on the diagram', () => {
    const pointer = (
      target: Element,
      type: string,
      x: number,
      y: number,
      init: MouseEventInit = {},
    ) =>
      target.dispatchEvent(
        new MouseEvent(type, {
          clientX: x,
          clientY: y,
          button: 0,
          bubbles: true,
          ...init,
        }),
      );
    const drawing = () => content().querySelector('svg') as SVGSVGElement;

    beforeEach(() => {
      // jsdom has no PointerEvent constructor; the handlers read mouse fields.
      Object.defineProperty(MouseEvent.prototype, 'pointerId', {
        value: 1,
        configurable: true,
      });
    });

    it('reports a press and release in one place, with what was under it', async () => {
      await render();
      const picks: CanvasPick[] = [];
      fixture.componentInstance.picked.subscribe((pick) => picks.push(pick));
      pointer(drawing(), 'pointerdown', 320, 240);
      pointer(drawing(), 'pointerup', 321, 241);
      expect(picks).toEqual([
        { target: drawing(), x: 320, y: 240, additive: false },
      ]);

      pointer(viewport(), 'pointerdown', 10, 10, { shiftKey: true });
      pointer(viewport(), 'pointerup', 10, 10, { shiftKey: true });
      expect(picks[1]).toEqual({
        target: viewport(),
        x: 10,
        y: 10,
        additive: true,
      });
    });

    it('does not take a drag for a click', async () => {
      await render();
      const picks: CanvasPick[] = [];
      fixture.componentInstance.picked.subscribe((pick) => picks.push(pick));
      pointer(drawing(), 'pointerdown', 300, 300);
      pointer(drawing(), 'pointermove', 340, 300);
      pointer(drawing(), 'pointerup', 340, 300);
      expect(picks).toEqual([]);
    });

    it('reports a double click on what the clicks were on', async () => {
      await render();
      const opened: CanvasPick[] = [];
      fixture.componentInstance.opened.subscribe((pick) => opened.push(pick));
      pointer(drawing(), 'pointerdown', 300, 300);
      pointer(drawing(), 'pointerup', 300, 300);
      // (Holding the pointer, the canvas itself is what the browser names.)
      pointer(viewport(), 'dblclick', 300, 300);
      expect(opened).toEqual([
        { target: drawing(), x: 300, y: 300, additive: false },
      ]);
    });

    it('leaves controls drawn on the canvas to themselves', async () => {
      await render();
      const picks: CanvasPick[] = [];
      const opened: CanvasPick[] = [];
      fixture.componentInstance.picked.subscribe((pick) => picks.push(pick));
      fixture.componentInstance.opened.subscribe((pick) => opened.push(pick));
      const control = document.createElement('span');
      control.setAttribute('data-canvas-ui', '');
      content().appendChild(control);
      const before = transform();

      pointer(control, 'pointerdown', 300, 300);
      pointer(control, 'pointermove', 380, 300);
      pointer(control, 'pointerup', 380, 300);
      pointer(control, 'dblclick', 380, 300);
      await settle();
      expect(picks).toEqual([]);
      expect(opened).toEqual([]);
      // …and dragging one does not move the diagram.
      expect(transform()).toEqual(before);
    });

    it('keeps its keys to itself: not for what is typed into something on it', async () => {
      await render();
      const before = transform();
      const field = document.createElement('textarea');
      content().appendChild(field);
      field.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
      field.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', bubbles: true }),
      );
      await settle();
      expect(transform()).toEqual(before);
    });
  });

  describe('the keyboard focus', () => {
    it('can be put on the canvas', async () => {
      await render();
      document.body.appendChild(element);
      fixture.componentInstance.focus();
      expect(document.activeElement).toBe(viewport());
      element.remove();
    });

    it('is taken up when what had it is gone, and left alone otherwise', async () => {
      await render();
      document.body.appendChild(element);
      const tool = document.createElement('button');
      element.appendChild(tool);
      tool.focus();

      fixture.componentInstance.keepFocus();
      await settle();
      expect(document.activeElement).toBe(tool);

      tool.remove();
      fixture.componentInstance.keepFocus();
      // (Something has to be drawn again for "afterwards" to come.)
      fixture.componentRef.setInput('busy', true);
      await settle();
      expect(document.activeElement).toBe(viewport());
      element.remove();
    });
  });

  it('labels every control for assistive technology', async () => {
    await render();
    const labels = [...element.querySelectorAll('.controls button')].map(
      (control) => control.getAttribute('aria-label'),
    );
    expect(labels).toEqual([
      'Zoom out',
      'Zoom 150%. Show at actual size',
      'Zoom in',
      'Fit to screen',
      'Actual size, 1:1',
      'Full screen',
    ]);
    expect(element.querySelector('.controls')?.getAttribute('role')).toBe(
      'toolbar',
    );
    expect(viewport().getAttribute('aria-label')).toBe('Diagram canvas');
  });
});
