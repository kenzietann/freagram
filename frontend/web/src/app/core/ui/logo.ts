import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The Freagram mark: a flow that branches into an "F". The orange node is
 * the one accent colour that is not themed — it is part of the brand.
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
      <rect width="32" height="32" rx="8" class="tile" />
      <path
        d="M11 24V11.5A3.5 3.5 0 0 1 14.5 8H21M11 16h8"
        class="flow"
        fill="none"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="22.5" cy="8" r="2.6" class="accent" />
      <circle cx="20.5" cy="16" r="2.6" class="node" />
      <circle cx="11" cy="24.5" r="2.6" class="node" />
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

    .tile {
      fill: var(--fg-primary);
    }

    .flow {
      stroke: var(--fg-on-primary);
    }

    .node {
      fill: var(--fg-on-primary);
    }

    .accent {
      fill: #fdba74;
    }

    :host-context([data-theme='dark']) .accent {
      fill: #c2410c;
    }

    .wordmark {
      font-size: 1.0625rem;
      font-weight: 750;
      letter-spacing: -0.03em;
    }
  `,
})
export class Logo {
  readonly size = input(28);
  readonly wordmark = input(false);
}
