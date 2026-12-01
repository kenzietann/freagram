import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The Freagram mark: a flow that branches into an "F", drawn with a ruler on
 * a square of ink. It is printed the same on every sheet, light or dark.
 */
@Component({
  selector: 'fg-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.with-wordmark]': 'wordmark()' },
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" class="tile" />
      <path
        d="M11 24.5V8h10.5M11 16.25h8.5"
        class="flow"
        fill="none"
        stroke-width="2.5"
        stroke-linecap="square"
        stroke-linejoin="miter"
      />
      <circle cx="22.5" cy="8" r="2.75" class="accent" />
      <circle cx="20.5" cy="16.25" r="2.75" class="node" />
      <circle cx="11" cy="24.5" r="2.75" class="node" />
    </svg>
    @if (wordmark()) {
      <span class="wordmark">Freagram</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      color: var(--fg-text);
    }

    svg {
      flex: none;
    }

    .tile {
      fill: var(--fg-brand);
    }

    .flow {
      stroke: var(--fg-on-brand);
    }

    .node {
      fill: var(--fg-on-brand);
    }

    .accent {
      fill: var(--fg-brand-node);
    }

    // Lettered, like the title of a drawing.
    .wordmark {
      font-family: var(--fg-font-display);
      font-size: 1.375rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      line-height: 1;
      text-transform: uppercase;
    }
  `,
})
export class Logo {
  readonly size = input(28);
  readonly wordmark = input(false);
}
