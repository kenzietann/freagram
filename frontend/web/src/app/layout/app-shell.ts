import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Search } from 'lucide';
import {
  CommandPalette,
  shortcut,
  usesCommandKey,
} from '../core/ui/command-palette';
import { Icon } from '../core/ui/icon';
import { Logo } from '../core/ui/logo';
import { UserMenu } from './user-menu';

/** Frame for every signed-in page: top bar, account menu, main landmark. */
@Component({
  selector: 'fg-app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Logo, UserMenu],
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
        <a
          class="nav__link"
          routerLink="/connect"
          routerLinkActive="is-active"
          ariaCurrentWhenActive="page"
        >
          Connect an agent
        </a>
      </nav>
      <div class="topbar__end">
        <button
          type="button"
          class="commands"
          [attr.aria-keyshortcuts]="keys.aria"
          (click)="palette.open()"
        >
          <fg-icon [icon]="icons.search" [size]="16" />
          <span>Commands</span>
          <kbd class="commands__keys" aria-hidden="true">{{ keys.shown }}</kbd>
        </button>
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

    // Opens the command palette. Says its shortcut, so that the next time
    // nobody needs the button.
    .commands {
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-2);
      min-height: var(--fg-control-height);
      padding: 0 var(--fg-space-3);
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-md);
      background: var(--fg-surface);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      cursor: pointer;

      &:hover {
        border-color: var(--fg-border-strong);
        color: var(--fg-text);
      }
    }

    .commands__keys {
      padding: 0 var(--fg-space-1);
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-sm);
      font-family: inherit;
      font-size: var(--fg-text-xs);
    }

    @media (max-width: 640px) {
      .commands span,
      .commands__keys {
        display: none;
      }
    }

    .main {
      min-width: 0;

      &:focus {
        outline: none;
      }
    }
  `,
})
export class AppShell {
  protected readonly palette = inject(CommandPalette);
  protected readonly icons = { search: Search };
  protected readonly keys = {
    shown: shortcut('K'),
    aria: usesCommandKey() ? 'Meta+K' : 'Control+K',
  };
}
