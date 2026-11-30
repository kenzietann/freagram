import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';

/** A stable hue per person, so the fallback avatar is recognisable. */
function hueFor(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % 360;
}

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...words[0]][0] ?? '';
  const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? '') : '';
  return (first + last).toUpperCase();
}

/**
 * A person's picture, falling back to coloured initials when there is no
 * image or it fails to load. Purely decorative: the name is always shown or
 * announced by the surrounding control.
 */
@Component({
  selector: 'fg-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[style.--_size.px]': 'size()',
    '[style.--_hue]': 'hue()',
  },
  template: `
    @if (showImage()) {
      <img
        [src]="src()"
        alt=""
        referrerpolicy="no-referrer"
        (error)="failed.set(true)"
      />
    } @else {
      <span>{{ initials() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: var(--_size);
      height: var(--_size);
      border-radius: 50%;
      overflow: hidden;
      background: hsl(var(--_hue) 45% 38%);
      color: #fff;
      font-size: calc(var(--_size) * 0.4);
      font-weight: 700;
      line-height: 1;
      user-select: none;
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly src = input<string | null>(null);
  readonly size = input(28);

  protected readonly failed = signal(false);
  protected readonly showImage = computed(() => !!this.src() && !this.failed());
  protected readonly initials = computed(() => initialsOf(this.name()));
  protected readonly hue = computed(() => hueFor(this.name()));
}
