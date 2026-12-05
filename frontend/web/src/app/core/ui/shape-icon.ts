import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * A small picture of a shape or a line style of the visual editor, so that
 * the menu shows what each one looks like before it is chosen. Unknown
 * variants draw nothing.
 */
@Component({
  selector: 'fg-shape-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 28 20"
      width="28"
      height="20"
      fill="none"
      [class.is-mirrored]="mirrored()"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linejoin="round"
      stroke-linecap="round"
      aria-hidden="true"
    >
      @switch (variant()) {
        @case ('rect') {
          <rect x="3" y="4" width="22" height="12" />
        }
        @case ('rounded') {
          <rect x="3" y="4" width="22" height="12" rx="3.5" />
        }
        @case ('stadium') {
          <rect x="2" y="4" width="24" height="12" rx="6" />
        }
        @case ('diamond') {
          <path d="M14 2 26 10 14 18 2 10Z" />
        }
        @case ('circle') {
          <circle cx="14" cy="10" r="8" />
        }
        @case ('hexagon') {
          <path d="M7 3h14l5 7-5 7H7l-5-7Z" />
        }
        @case ('cylinder') {
          <path
            d="M5 5.5c0-1.4 4-2.5 9-2.5s9 1.1 9 2.5-4 2.5-9 2.5-9-1.1-9-2.5Zm0 0v9c0 1.4 4 2.5 9 2.5s9-1.1 9-2.5v-9"
          />
        }
        @case ('subroutine') {
          <rect x="3" y="4" width="22" height="12" />
          <path d="M6.5 4v12M21.5 4v12" />
        }
        @case ('lean-right') {
          <path d="M7 4h19l-5 12H2Z" />
        }
        @case ('trapezoid') {
          <path d="M7 4h14l5 12H2Z" />
        }
        @case ('doublecircle') {
          <circle cx="14" cy="10" r="8.25" />
          <circle cx="14" cy="10" r="5.5" />
        }
        @case ('odd') {
          <path d="M2 4h24v12H2l6-6Z" />
        }

        @case ('participant') {
          <rect x="4" y="5" width="20" height="10" rx="1.5" />
        }
        @case ('actor') {
          <circle cx="14" cy="5" r="2.75" />
          <path d="M14 8v5.5M9 10h10M14 13.5 10.5 18M14 13.5l3.5 4.5" />
        }

        @case ('arrow') {
          <path d="M2 10h22" />
          <path d="m20 6 5 4-5 4" />
        }
        @case ('solid') {
          <path d="M2 10h20" />
          <path d="m20 6.5 5 3.5-5 3.5Z" fill="currentColor" />
        }
        @case ('line') {
          <path d="M2 10h24" />
        }
        @case ('dotted') {
          <path d="M2 10h21" stroke-dasharray="1.5 3" />
          <path d="m20 6 5 4-5 4" />
        }
        @case ('dashed') {
          <path d="M2 10h19" stroke-dasharray="4 2.5" />
          <path d="m20 6.5 5 3.5-5 3.5Z" fill="currentColor" />
        }
        @case ('thick') {
          <path d="M2 10h20" stroke-width="3.25" />
          <path d="m19.5 5.5 6 4.5-6 4.5Z" fill="currentColor" />
        }
        @case ('async') {
          <path d="M2 10h23M20 6l5 4-5 4" />
        }
        @case ('async-dashed') {
          <path d="M2 10h22" stroke-dasharray="4 2.5" />
          <path d="m20 6 5 4-5 4" />
        }
        @case ('cross') {
          <path d="M2 10h19M20 6.5l5 7M25 6.5l-5 7" />
        }
        @case ('dashed-line') {
          <path d="M2 10h24" stroke-dasharray="4 2.5" />
        }

        <!-- The ends of an ER relationship, with the entity on the right
             (mirrored for the start of one), and its line. -->
        @case ('exactly-one') {
          <path d="M2 10h24M17 5v10M21 5v10" />
        }
        @case ('zero-or-one') {
          <path d="M2 10h9M17 10h9M21 5v10" />
          <circle cx="14" cy="10" r="2.75" />
        }
        @case ('one-or-more') {
          <path d="M2 10h24M15 5v10M19 10l7-6M19 10l7 6" />
        }
        @case ('zero-or-more') {
          <path d="M2 10h7M15 10h11M19 10l7-6M19 10l7 6" />
          <circle cx="12" cy="10" r="2.75" />
        }
        @case ('identifying') {
          <path d="M2 10h24" />
        }
        @case ('non-identifying') {
          <path d="M2 10h24" stroke-dasharray="4 2.5" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      color: var(--_ink-muted, var(--fg-text-muted));
    }

    svg {
      display: block;
      max-width: none;

      &.is-mirrored {
        transform: scaleX(-1);
      }
    }
  `,
})
export class ShapeIcon {
  readonly variant = input.required<string>();
  /** Drawn the other way round: for the start of an ER relationship. */
  readonly mirrored = input(false);
}
