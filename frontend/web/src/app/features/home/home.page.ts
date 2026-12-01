import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowRight } from 'lucide';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../core/mermaid/mermaid-renderer';
import { ThemeService } from '../../core/theme/theme.service';
import { Icon } from '../../core/ui/icon';
import { Logo } from '../../core/ui/logo';
import { KEY_PLACEHOLDER, clientSetups } from '../connect/snippets';

/** The diagram of the hero: its source is shown next to its drawing. */
export const HERO_CODE = `flowchart LR
  order[Order placed] --> pay{Payment ok?}
  pay -->|yes| pack[Pack the parcel]
  pay -->|no| retry[Ask to pay again]
  pack --> ship[Hand to courier]
  ship --> done([Delivered])`;

type TokenKind = 'keyword' | 'operator' | 'string' | 'bracket' | 'name';

interface Token {
  kind: TokenKind;
  text: string;
}

interface CodeLine {
  tokens: Token[];
  /** Somebody's cursor at the end of this line. */
  cursor?: { name: string; agent: boolean };
}

const TOKEN =
  /(flowchart|LR)\b|(-->)|(\|[^|]*\|)|([[\](){}]+)|([^\s[\](){}|-]+|-|\s+)/g;

/** Colours a line the way the editor does: enough for six lines of a flow. */
export function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  for (const match of line.matchAll(TOKEN)) {
    const kind: TokenKind = match[1]
      ? 'keyword'
      : match[2]
        ? 'operator'
        : match[3]
          ? 'string'
          : match[4]
            ? 'bracket'
            : 'name';
    tokens.push({ kind, text: match[0] });
  }
  return tokens;
}

/** Who is in the diagram of the hero, and on which line they are typing. */
const CURSORS: Record<number, { name: string; agent: boolean }> = {
  2: { name: 'Grace', agent: false },
  4: { name: 'Agent', agent: true },
};

/**
 * What a visitor who is not signed in sees at `/`: what Freagram is, shown
 * with the thing itself — a diagram drawn by the app's own renderer from the
 * code next to it.
 */
@Component({
  selector: 'fg-home-page',
  imports: [Icon, Logo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private readonly renderer = inject(MermaidRenderer);
  private readonly theme = inject(ThemeService);
  private readonly drawing =
    viewChild.required<ElementRef<HTMLElement>>('drawing');

  protected readonly icons = { arrow: ArrowRight };
  protected readonly lines: CodeLine[] = HERO_CODE.split('\n').map(
    (line, index) => ({ tokens: tokenize(line), cursor: CURSORS[index] }),
  );
  protected readonly drawn = signal(false);

  /** The one command that connects an agent, as the app itself gives it. */
  protected readonly connectCommand = clientSetups(
    `${window.location.origin}/mcp`,
    KEY_PLACEHOLDER,
  )[0].snippet;

  constructor() {
    // Drawn again when the page changes between light and dark.
    effect(() => {
      const dark = this.theme.resolved() === 'dark';
      untracked(() => void this.draw(dark));
    });
  }

  private async draw(dark: boolean): Promise<void> {
    let outcome;
    try {
      outcome = await this.renderer.render(HERO_CODE, {
        theme: dark ? 'graphite' : 'tidewater',
        layout: 'elk',
      });
    } catch {
      // Without the drawing the page still says everything in words.
      return;
    }
    if (!outcome.ok) return;
    if ((this.theme.resolved() === 'dark') !== dark) return;
    this.show(outcome);
  }

  private show(diagram: RenderedDiagram): void {
    const svg = diagram.svg;
    svg.setAttribute('role', 'img');
    svg.setAttribute(
      'aria-label',
      'The diagram the code draws: an order is paid, packed, shipped and delivered',
    );
    svg.style.maxWidth = '100%';
    svg.style.height = 'auto';
    this.drawing().nativeElement.replaceChildren(svg);
    this.drawn.set(true);
  }

  protected scrollTo(event: Event, id: string): void {
    event.preventDefault();
    const target = document.getElementById(id);
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  }
}
