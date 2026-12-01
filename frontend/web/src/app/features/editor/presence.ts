import { CdkConnectedOverlay, CdkOverlayOrigin } from '@angular/cdk/overlay';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
  inject,
} from '@angular/core';
import type { CollabUser } from '@freagram/shared';
import { Avatar } from '../../core/ui/avatar';
import { I18n } from '../../core/i18n/i18n.service';

/** How many faces fit in the header before the rest become "+N". */
const MAX_FACES = 3;

/**
 * Who else has the diagram open right now: a short stack of avatars, each
 * ringed in the colour of that person's cursor, that opens the full list.
 */
@Component({
  selector: 'fg-presence',
  imports: [Avatar, CdkConnectedOverlay, CdkOverlayOrigin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (people().length > 0) {
      <button
        #origin="cdkOverlayOrigin"
        cdkOverlayOrigin
        type="button"
        class="faces"
        aria-controls="presence-list"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="summary()"
        [title]="summary()"
        (click)="open.set(!open())"
      >
        @for (person of faces(); track person.id) {
          <fg-avatar
            class="faces__face"
            [style.--_ring]="person.color"
            [name]="person.name"
            [src]="person.avatarUrl"
            [size]="26"
          />
        }
        @if (extra() > 0) {
          <span class="faces__more">+{{ extra() }}</span>
        }
      </button>

      <ng-template
        cdkConnectedOverlay
        [cdkConnectedOverlayOrigin]="origin"
        [cdkConnectedOverlayOpen]="open()"
        [cdkConnectedOverlayPositions]="positions"
        (overlayOutsideClick)="open.set(false)"
        (overlayKeydown)="onKey($event)"
        (detach)="open.set(false)"
      >
        <div
          id="presence-list"
          class="fg-menu list"
          role="group"
          [attr.aria-label]="t('Also in this diagram')"
        >
          <div class="fg-menu__label">{{ t('Also in this diagram') }}</div>
          <ul>
            @for (person of people(); track person.id) {
              <li class="list__person">
                <fg-avatar
                  class="faces__face"
                  [style.--_ring]="person.color"
                  [name]="person.name"
                  [src]="person.avatarUrl"
                  [size]="24"
                />
                <span class="list__name">{{ person.name }}</span>
                <span class="list__role">{{
                  t(person.canEdit ? 'Editing' : 'Viewing')
                }}</span>
              </li>
            }
          </ul>
        </div>
      </ng-template>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .faces {
      display: inline-flex;
      align-items: center;
      padding: var(--fg-space-1);
      border-radius: var(--fg-radius-full);
      cursor: pointer;
      transition: background-color var(--fg-duration-fast) var(--fg-ease);

      &:hover,
      &[aria-expanded='true'] {
        background: var(--fg-surface-2);
      }

      &:focus-visible {
        outline: 2px solid var(--fg-primary);
        outline-offset: 2px;
      }
    }

    .faces__face {
      // A ring in the person's cursor colour, set off from the bar.
      box-shadow:
        0 0 0 2px var(--fg-surface),
        0 0 0 4px var(--_ring, var(--fg-border));
    }

    .faces > .faces__face + .faces__face,
    .faces__more {
      margin-left: 2px;
    }

    .faces > .faces__face {
      margin-inline: 3px;
    }

    .faces__more {
      padding: 0 var(--fg-space-2) 0 var(--fg-space-1);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      font-weight: 600;
    }

    .list {
      min-width: 15rem;
      max-width: 22rem;
      max-height: 60vh;
      overflow: auto;

      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
    }

    .list__person {
      display: flex;
      align-items: center;
      gap: var(--fg-space-3);
      padding: var(--fg-space-2) var(--fg-space-3);
    }

    .list__name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .list__role {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    @media (prefers-reduced-motion: reduce) {
      .faces {
        transition: none;
      }
    }
  `,
})
export class Presence {
  protected readonly t = inject(I18n).t;
  /** Everybody else in the diagram, one entry per person. */
  readonly people = input.required<CollabUser[]>();

  protected readonly open = signal(false);
  protected readonly faces = computed(() => this.people().slice(0, MAX_FACES));
  protected readonly extra = computed(() =>
    Math.max(0, this.people().length - MAX_FACES),
  );
  protected readonly summary = computed(() => {
    const names = this.people().map((person) => person.name);
    if (names.length === 1) {
      return this.t('{name} is also here', { name: names[0] });
    }
    if (names.length === 2) {
      return this.t('{a} and {b} are also here', { a: names[0], b: names[1] });
    }
    return this.t('{n} other people are here', { n: names.length });
  });

  protected readonly positions: ConnectedPosition[] = [
    {
      originX: 'end',
      originY: 'bottom',
      overlayX: 'end',
      overlayY: 'top',
      offsetY: 6,
    },
    {
      originX: 'start',
      originY: 'bottom',
      overlayX: 'start',
      overlayY: 'top',
      offsetY: 6,
    },
  ];

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.open.set(false);
  }
}
