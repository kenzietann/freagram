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
      <a class="fg-btn fg-btn--primary" routerLink="/">Go to your diagrams</a>
    </main>
  `,
  styles: `
    .not-found {
      display: grid;
      justify-items: center;
      align-content: center;
      gap: var(--fg-space-4);
      min-height: 100dvh;
      padding: var(--fg-space-6);
      text-align: center;

      h1 {
        font-size: var(--fg-text-2xl);
      }

      p {
        max-width: 28rem;
        color: var(--fg-text-muted);
      }
    }
  `,
})
export class NotFoundPage {}
