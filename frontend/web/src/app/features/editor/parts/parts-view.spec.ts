import {
  Component,
  Injector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MermaidRenderer } from '../../../core/mermaid/mermaid-renderer';
import type { DiagramCanvas } from '../diagram-canvas';
import { PartsPresenter } from './parts-presenter';
import { PartsView } from './parts-view';

const CODE = [
  'flowchart LR',
  '  subgraph web[Web]',
  '    a[Browser]',
  '  end',
  '  subgraph api[API]',
  '    b[Nest]',
  '    subgraph db[Data]',
  '      c[(Postgres)]',
  '    end',
  '  end',
  '  a --> b --> c',
].join('\n');

function makeView(): PartsView {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: MermaidRenderer,
        useValue: { render: () => new Promise(() => undefined) },
      },
    ],
  });
  return runInInjectionContext(TestBed.inject(Injector), () => {
    return new PartsView({
      code: () => CODE,
      rendered: () => null,
      style: () => ({}) as never,
    });
  });
}

describe('PartsView, presented', () => {
  it('steps through the whole diagram, then each part in order', () => {
    const view = makeView();
    expect(view.steps()).toEqual([null, 'web', 'api', 'db']);

    view.present();
    expect(view.presenting()).toBe(true);
    expect(view.step()).toBe(0);

    view.next();
    expect(view.selected()).toBe('web');
    view.next();
    view.next();
    expect(view.selected()).toBe('db');
    // Not past the last one, nor before the first.
    view.next();
    expect(view.step()).toBe(3);
    view.goTo(-5);
    expect(view.selected()).toBeNull();
    view.previous();
    expect(view.step()).toBe(0);
  });

  it('keeps showing parts on their own through the whole-diagram slide', () => {
    const view = makeView();
    view.present();
    view.next();
    view.setMode('solo');
    expect(view.mode()).toBe('solo');

    view.previous();
    expect(view.mode()).toBe('whole');
    view.next();
    expect(view.mode()).toBe('solo');

    // Outside a presentation, the whole diagram resets it.
    view.stopPresenting();
    view.select(null);
    view.select('web');
    expect(view.mode()).toBe('whole');
  });
});

@Component({
  imports: [PartsPresenter],
  template: `<fg-parts-presenter [view]="view" [canvas]="canvas" />`,
})
class Host {
  view!: PartsView;
  readonly full = signal(false);
  readonly canvas = {
    isFullscreen: this.full,
    toggleFullscreen: async () => this.full.set(!this.full()),
    fit: () => undefined,
    fitTo: () => undefined,
  } as unknown as DiagramCanvas;
}

describe('PartsPresenter', () => {
  async function render() {
    const view = makeView();
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.view = view;
    view.present();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { view, fixture, host: fixture.componentInstance };
  }

  const press = (key: string) =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true }),
    );

  it('fills the screen, steps with the keys and ends with Escape', async () => {
    const { view, fixture, host } = await render();
    expect(host.full()).toBe(true);
    const caption = () =>
      [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll(
          '.caption > span',
        ),
      ]
        .map((span) => span.textContent?.trim())
        .join(' ');
    expect(caption()).toBe('1 / 4 Whole diagram');

    press('ArrowRight');
    press(' ');
    fixture.detectChanges();
    expect(caption()).toBe('3 / 4 API');
    press('End');
    expect(view.selected()).toBe('db');
    press('Home');
    expect(view.selected()).toBeNull();

    press('Escape');
    expect(view.presenting()).toBe(false);
    expect(host.full()).toBe(false);
  });

  it('ends when full screen is left some other way', async () => {
    const { view, fixture, host } = await render();
    host.full.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(view.presenting()).toBe(false);
  });
});
