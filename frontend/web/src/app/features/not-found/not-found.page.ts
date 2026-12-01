import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Logo } from '../../core/ui/logo';

@Component({
  selector: 'fg-not-found-page',
  imports: [RouterLink, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="not-found">
      <fg-logo [size]="40" />
      <h1>Page not found</h1>
      <p>
        That address does not lead anywhere. It may have been moved or deleted.
      </p>
      <a class="fg-btn fg-btn--primary fg-btn--lg" routerLink="/"
        >Go to your diagrams</a
      >
      <span class="fg-sheet__mark fg-lettering" aria-hidden="true"
        >Not in the set</span
      >
    </main>
  `,
  styles: `
    // A sheet that is not in the set: empty but for its frame.
    :host {
      display: block;
      min-height: 100dvh;
      padding: var(--fg-space-4);
      background: var(--fg-table);
    }

    .not-found {
      position: relative;
      display: grid;
      justify-items: center;
      align-content: center;
      gap: var(--fg-space-4);
      min-height: calc(100dvh - var(--fg-space-4) * 2);
      padding: var(--fg-space-12) var(--fg-space-6);
      background-color: var(--fg-surface-2);
      background-image:
        linear-gradient(var(--fg-grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--fg-grid) 1px, transparent 1px);
      background-size: 28px 28px;
      text-align: center;
      animation: fg-sheet-in var(--fg-duration-enter) var(--fg-ease) both;

      &::before {
        content: '';
        position: absolute;
        inset: var(--fg-space-4);
        border: var(--fg-rule-width) solid var(--fg-rule);
        pointer-events: none;
      }

      h1 {
        color: var(--fg-primary);
        font-size: clamp(3rem, 2rem + 5vw, 6rem);
        font-weight: 700;
        line-height: 0.95;
      }

      p {
        max-width: 28rem;
        font-size: var(--fg-text-lg);
      }
    }
  `,
})
export class NotFoundPage {}
