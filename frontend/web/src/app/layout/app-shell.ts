import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';
import { sheetOf } from './sheets';
import { ExternalLink, Search } from 'lucide';
import {
  CommandPalette,
  shortcut,
  usesCommandKey,
} from '../core/ui/command-palette';
import { Icon } from '../core/ui/icon';
import { Logo } from '../core/ui/logo';
import { UserMenu } from './user-menu';
import { I18n } from '../core/i18n/i18n.service';

/** Frame for every signed-in page: top bar, account menu, main landmark. */
@Component({
  selector: 'fg-app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Logo, UserMenu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="fg-skip-link" href="#main">{{ t('Skip to content') }}</a>
    <header class="topbar">
      <a
        class="brand"
        routerLink="/"
        [attr.aria-label]="t('Freagram — your diagrams')"
      >
        <fg-logo [size]="26" [wordmark]="true" />
      </a>
      <nav class="nav" [attr.aria-label]="t('Main')">
        <a
          class="nav__link"
          routerLink="/"
          routerLinkActive="is-active"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          {{ t('Diagrams') }}
        </a>
        <a
          class="nav__link"
          routerLink="/connect"
          routerLinkActive="is-active"
          ariaCurrentWhenActive="page"
        >
          {{ t('Connect an agent') }}
        </a>
        <a
          class="nav__link nav__link--out"
          href="/api/docs"
          target="_blank"
          rel="noopener"
        >
          {{ t('API reference') }}
          <fg-icon [icon]="icons.external" [size]="14" />
        </a>
      </nav>
      <div class="topbar__end">
        @if (sheet(); as current) {
          <span class="sheet fg-lettering">
            {{ t('Sheet {n}', { n: current.number }) }}
            <b>{{ t(current.name) }}</b>
          </span>
        }
        <button
          type="button"
          class="commands"
          [attr.aria-keyshortcuts]="keys.aria"
          (click)="palette.open()"
        >
          <fg-icon [icon]="icons.search" [size]="16" />
          <span>{{ t('Commands') }}</span>
          <kbd class="commands__keys" aria-hidden="true">{{ keys.shown }}</kbd>
        </button>
        <span class="account"><fg-user-menu /></span>
      </div>
    </header>
    <main id="main" class="main fg-film" tabindex="-1">
      <router-outlet />
    </main>
  `,
  styles: `
    :host {
      display: grid;
      // As wide as the window: what does not fit scrolls inside its own strip
      // instead of widening every page (on a phone the top bar's tabs do).
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: var(--fg-topbar-height) 1fr;
      min-height: 100dvh;
    }

    // The strip along the top of every sheet: ruled into cells, like a title
    // block. The cell of the page somebody is on is printed in negative.
    .topbar {
      position: sticky;
      top: 0;
      z-index: var(--fg-z-sticky);
      display: flex;
      align-items: stretch;
      border-bottom: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-surface);
      // It keeps its place while the page under it changes.
      view-transition-name: fg-topbar;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      padding: 0 var(--fg-space-4);
      border-right: var(--fg-rule-width) solid var(--fg-rule);
      color: var(--fg-primary);
      text-decoration: none;

      fg-logo {
        color: inherit;
      }

      &:focus-visible {
        outline-offset: -4px;
      }
    }

    .nav {
      display: flex;
      align-items: stretch;
      flex: none;
      min-width: 0;
    }

    .nav__link {
      display: inline-flex;
      align-items: center;
      padding: 0 var(--fg-space-5);
      border-right: var(--fg-rule-width) solid var(--fg-rule);
      color: var(--fg-text);
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      transition:
        background-color var(--fg-duration-fast) var(--fg-ease),
        color var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        background: var(--fg-primary-soft);
        color: var(--fg-text);
      }

      &.is-active {
        background: var(--fg-primary);
        color: var(--fg-on-primary);
      }

      &:focus-visible {
        outline-offset: -4px;
      }

      &.is-active:focus-visible {
        outline-color: var(--fg-on-primary);
      }
    }

    // Leaves the app for the API's own pages, in a new tab.
    .nav__link--out {
      gap: var(--fg-space-2);

      fg-icon {
        color: var(--fg-text-muted);
      }
    }

    .topbar__end {
      display: flex;
      align-items: stretch;
      margin-left: auto;
    }

    // Which sheet of the set this is. The number finds it in the commands.
    .sheet {
      display: grid;
      align-content: center;
      padding: 0 var(--fg-space-4);
      border-left: var(--fg-rule-width) solid var(--fg-rule);
      color: var(--fg-primary);
      white-space: nowrap;

      b {
        color: var(--fg-text);
        font-family: var(--fg-font-sans);
        font-size: var(--fg-text-md);
        font-weight: 600;
        letter-spacing: 0;
        line-height: 1.2;
        text-transform: none;
      }
    }

    // Opens the command palette. Says its shortcut, so that the next time
    // nobody needs the button.
    .commands {
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-2);
      padding: 0 var(--fg-space-4);
      border-left: var(--fg-rule-width) solid var(--fg-rule);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-md);
      font-weight: 600;
      cursor: pointer;
      transition:
        background-color var(--fg-duration-fast) var(--fg-ease),
        color var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        background: var(--fg-primary-soft);
        color: var(--fg-text);
      }

      &:focus-visible {
        outline-offset: -4px;
      }
    }

    .commands__keys {
      padding: 0 var(--fg-space-1);
      font-family: inherit;
      font-size: var(--fg-text-xs);
    }

    .account {
      display: grid;
      place-items: center;
      padding: 0 var(--fg-space-3);
      border-left: var(--fg-rule-width) solid var(--fg-rule);
    }

    // The sheet name is the first to go when the top bar gets crowded.
    @media (max-width: 72rem) {
      .sheet {
        display: none;
      }
    }

    @media (max-width: 40rem) {
      .brand {
        padding: 0 var(--fg-space-3);

        // (The mark alone: the name is in the title of the page.)
        ::ng-deep .wordmark {
          display: none;
        }
      }

      // Should the pages ever outgrow the strip, they scroll inside it
      // instead of widening the page.
      .nav {
        flex: 1 1 0;
        overflow-x: auto;
        scrollbar-width: none;
      }

      // (The rule after the last page would close a cell with nothing in it.)
      .nav__link:last-child {
        border-right: 0;
      }

      .account {
        padding: 0 var(--fg-space-2);
      }

      .nav__link {
        padding: 0 var(--fg-space-3);
      }

      .commands {
        padding: 0 var(--fg-space-3);
      }

      .commands__keys {
        display: none;
      }

      // Out of sight, not gone: the icon alone is what is seen, and the
      // button is still called "Commands".
      .commands span {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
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
  protected readonly t = inject(I18n).t;
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** The sheet of the drawing set the page on screen is. */
  protected readonly sheet = computed(() => sheetOf(this.url()));

  protected readonly palette = inject(CommandPalette);
  protected readonly icons = { search: Search, external: ExternalLink };
  protected readonly keys = {
    shown: shortcut('K'),
    aria: usesCommandKey() ? 'Meta+K' : 'Control+K',
  };
}
