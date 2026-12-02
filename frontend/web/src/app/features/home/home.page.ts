import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ArrowRight } from 'lucide';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { Icon } from '../../core/ui/icon';
import { Logo } from '../../core/ui/logo';
import { HomeAgents } from './agents.section';
import { HomeFree } from './free.section';
import { type DrawingOutcome, SheetDrawing } from './sheet-drawing';
import { type SpecCursor, SpecEditor } from './spec-editor';
import { namesIn } from './spec-tokens';
import { HomeWays } from './ways.section';
import { I18n, msg } from '../../core/i18n/i18n.service';
import { LanguagePicker } from '../../core/i18n/language-picker';

export { tokenize } from './spec-tokens';

/** The diagram of the hero: its source is shown next to its drawing. */
export const HERO_CODE = `flowchart TD
  order[Order placed] --> pay{Payment ok?}
  pay -->|yes| pack[Pack the parcel]
  pay -->|no| retry[Ask to pay again]
  pack --> ship[Hand to courier]`;

/** Who is in the diagram of the hero, and on which line they are typing. */
const CURSORS: Readonly<Record<number, SpecCursor>> = {
  2: { name: 'Grace', agent: false },
  4: { name: 'Agent', agent: true },
};

/** The revision the sample sheet is at when the page opens. */
const FIRST_REV = 7;
/** How long the reader has to stop typing before the sheet is drawn again. */
const DRAW_AFTER_MS = 280;

/**
 * What a visitor who is not signed in sees at `/`: what Freagram is, shown
 * with the thing itself. The page is a set of drawing sheets; on the first,
 * the app's own renderer draws a diagram from the code next to it, and draws
 * it again when the visitor changes that code.
 */
@Component({
  selector: 'fg-home-page',
  imports: [
    Icon,
    LanguagePicker,
    Logo,
    RouterLink,
    SpecEditor,
    SheetDrawing,
    HomeWays,
    HomeAgents,
    HomeFree,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  protected readonly t = inject(I18n).t;
  private readonly hero = viewChild.required<ElementRef<HTMLElement>>('hero');
  private readonly spec = viewChild(SpecEditor);

  protected readonly icons = { arrow: ArrowRight };
  protected readonly cursors = CURSORS;
  protected readonly zonesAcross = ['1', '2', '3', '4', '5', '6', '7', '8'];
  protected readonly zonesDown = ['A', 'B', 'C', 'D', 'E'];

  /** What is in the spec: the code the page came with, until somebody types. */
  protected readonly code = signal(HERO_CODE);
  /** What is drawn: the code, once the reader has stopped typing. */
  protected readonly drawnCode = toSignal(
    toObservable(this.code).pipe(
      debounceTime(DRAW_AFTER_MS),
      distinctUntilChanged(),
    ),
    { initialValue: HERO_CODE },
  );
  protected readonly edited = computed(() => this.code() !== HERO_CODE);
  protected readonly rev = signal(FIRST_REV);
  /** Why the code does not draw, when it does not. */
  protected readonly problem = signal<{
    line: number | null;
    message: string;
  } | null>(null);
  protected readonly status = computed(() => {
    if (this.code() !== this.drawnCode()) return msg('Drawing…');
    return this.problem() ? msg('Does not draw yet') : msg('Drawn');
  });

  /** The nodes of the line the reader points at, to mark on the drawing. */
  protected readonly marked = computed(() => {
    const line = this.spec()?.pointed();
    if (line === null || line === undefined) return [];
    return namesIn(this.code().split('\n')[line] ?? '');
  });

  private lastDrawn = HERO_CODE;

  constructor() {
    const destroyRef = inject(DestroyRef);
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // The sheets on the table shift a little with the pointer. Listened to
    // by hand: nothing on the page has to be checked when the pointer moves.
    afterNextRender(() => {
      // What is drawn as it scrolls into view waits for the first scroll.
      const onScroll = () => host.classList.add('is-scrolled');
      window.addEventListener('scroll', onScroll, {
        once: true,
        passive: true,
      });
      destroyRef.onDestroy(() =>
        window.removeEventListener('scroll', onScroll),
      );

      const hero = this.hero().nativeElement;
      if (
        typeof window.matchMedia !== 'function' ||
        !window.matchMedia('(hover: hover) and (pointer: fine)').matches ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      let frame = 0;
      const onMove = (event: PointerEvent) => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const box = hero.getBoundingClientRect();
          const x = ((event.clientX - box.left) / box.width) * 2 - 1;
          const y = ((event.clientY - box.top) / box.height) * 2 - 1;
          hero.style.setProperty('--fg-pointer-x', x.toFixed(3));
          hero.style.setProperty('--fg-pointer-y', y.toFixed(3));
        });
      };
      hero.addEventListener('pointermove', onMove, { passive: true });
      destroyRef.onDestroy(() => {
        hero.removeEventListener('pointermove', onMove);
        if (frame) cancelAnimationFrame(frame);
      });
    });
  }

  protected onOutcome(outcome: DrawingOutcome): void {
    if (!outcome.ok) {
      this.problem.set(
        outcome.error
          ? { line: outcome.error.line, message: outcome.error.message }
          : null,
      );
      return;
    }
    this.problem.set(null);
    // Every change that draws is a revision of the sheet.
    const drawn = this.drawnCode();
    if (drawn !== this.lastDrawn) {
      this.lastDrawn = drawn;
      this.rev.update((rev) => rev + 1);
    }
  }

  /** Back to the code the page came with. */
  protected reset(): void {
    this.lastDrawn = HERO_CODE;
    this.rev.set(FIRST_REV);
    this.problem.set(null);
    this.code.set(HERO_CODE);
  }

  protected scrollTo(event: Event, id: string): void {
    event.preventDefault();
    const target = document.getElementById(id);
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  }
}
