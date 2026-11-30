import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Logo } from '../core/ui/logo';
import { UserMenu } from './user-menu';

/** Frame for every signed-in page: top bar, account menu, main landmark. */
@Component({
  selector: 'fg-app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo, UserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="fg-skip-link" href="#main">Skip to content</a>
    <header class="topbar">
      <a class="brand" routerLink="/" aria-label="Freagram — your diagrams">
        <fg-logo [wordmark]="true" />
      </a>
      <nav class="nav" aria-label="Main">
        <a
          class="nav__link"
          routerLink="/"
          routerLinkActive="is-active"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          Diagrams
        </a>
      </nav>
      <div class="topbar__end">
        <fg-user-menu />
      </div>
    </header>
    <main id="main" class="main" tabindex="-1">
      <router-outlet />
    </main>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-rows: var(--fg-topbar-height) 1fr;
      min-height: 100dvh;
    }

    .topbar {
      position: sticky;
      top: 0;
      z-index: var(--fg-z-sticky);
      display: flex;
      align-items: center;
      gap: var(--fg-space-6);
      padding: 0 var(--fg-space-4);
      border-bottom: 1px solid var(--fg-border);
      background: var(--fg-surface);
    }

    .brand {
      display: inline-flex;
      border-radius: var(--fg-radius-md);
      text-decoration: none;
    }

    .nav {
      display: flex;
      align-items: stretch;
      gap: var(--fg-space-1);
      align-self: stretch;
    }

    .nav__link {
      position: relative;
      display: inline-flex;
      align-items: center;
      padding: 0 var(--fg-space-3);
      color: var(--fg-text-muted);
      font-weight: 600;
      text-decoration: none;

      &:hover {
        color: var(--fg-text);
      }

      &.is-active {
        color: var(--fg-text);

        &::after {
          content: '';
          position: absolute;
          inset: auto var(--fg-space-3) -1px;
          height: 2px;
          border-radius: 2px 2px 0 0;
          background: var(--fg-primary);
        }
      }
    }

    .topbar__end {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      margin-left: auto;
    }

    .main {
      min-width: 0;

      &:focus {
        outline: none;
      }
    }
  `,
})
export class AppShell {}
