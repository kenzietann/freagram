import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
} from '@angular/core';
import type { IconNode } from 'lucide';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Renders a Lucide icon definition as an inline SVG.
 *
 * Icons are decorative by default (`aria-hidden`): the control that contains
 * one must carry its own text or `aria-label`.
 */
@Component({
  selector: 'fg-icon',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      line-height: 0;
    }
  `,
})
export class Icon {
  readonly icon = input.required<IconNode>();
  readonly size = input(16);
  readonly strokeWidth = input(2);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect(() => {
      const size = String(this.size());
      const svg = document.createElementNS(SVG_NS, 'svg');
      const attributes: Record<string, string> = {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': String(this.strokeWidth()),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        focusable: 'false',
      };
      for (const [name, value] of Object.entries(attributes)) {
        svg.setAttribute(name, value);
      }
      for (const [tag, nodeAttributes] of this.icon()) {
        const child = document.createElementNS(SVG_NS, tag);
        for (const [name, value] of Object.entries(nodeAttributes)) {
          if (value !== undefined) child.setAttribute(name, String(value));
        }
        svg.appendChild(child);
      }
      this.host.nativeElement.replaceChildren(svg);
    });
  }
}
