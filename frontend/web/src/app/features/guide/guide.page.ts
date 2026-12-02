import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowRight, Search, SearchX } from 'lucide';
import { I18n } from '../../core/i18n/i18n.service';
import { Keys } from '../../core/shortcuts/keys';
import { Shortcuts } from '../../core/shortcuts/shortcuts';
import { ShortcutsDialogService } from '../../core/shortcuts/shortcuts-dialog.service';
import { Icon } from '../../core/ui/icon';
import { GUIDE, type GuideItem } from './guide-content';

/**
 * Everything Freagram does, and how: one page, in sections, with a table of
 * contents and a search. The keys shown are the ones the person uses now.
 */
@Component({
  selector: 'fg-guide-page',
  imports: [Icon, Keys, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="guide">
      <header class="guide__header">
        <p class="guide__kicker fg-lettering">{{ t('Help') }}</p>
        <h1 class="guide__title">{{ t('User guide') }}</h1>
        <p class="guide__lead">
          {{
            t(
              'Everything Freagram can do, and how to do it. Shortcuts shown here follow your own settings.'
            )
          }}
        </p>
        <div class="guide__search">
          <fg-icon [icon]="icons.search" [size]="16" />
          <label class="fg-visually-hidden" for="guide-search">{{
            t('Search the guide')
          }}</label>
          <input
            id="guide-search"
            class="fg-input"
            type="search"
            autocomplete="off"
            [placeholder]="t('Search the guide')"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
      </header>

      <div class="guide__layout">
        <nav class="toc" [attr.aria-label]="t('Contents')">
          <p class="toc__title fg-lettering">{{ t('Contents') }}</p>
          <ol class="toc__list">
            @for (section of sections(); track section.id) {
              <li>
                <a
                  class="toc__link"
                  [href]="'#' + section.id"
                  (click)="jump($event, section.id)"
                >
                  <fg-icon [icon]="section.icon" [size]="16" />
                  {{ t(section.title) }}
                </a>
              </li>
            }
          </ol>
          <button
            type="button"
            class="fg-btn fg-btn--block toc__shortcuts"
            (click)="shortcutsDialog.toggle()"
          >
            {{ t('Keyboard shortcuts') }}
            <fg-keys class="is-small" [combo]="shortcuts.keys('help')" />
          </button>
        </nav>

        <div class="content">
          @for (section of sections(); track section.id; let index = $index) {
            <section
              class="section"
              [id]="section.id"
              [attr.aria-labelledby]="section.id + '-title'"
            >
              <header class="section__header">
                <span class="section__icon" aria-hidden="true">
                  <fg-icon [icon]="section.icon" [size]="20" />
                </span>
                <div>
                  <p class="section__number fg-lettering">
                    {{ number(index) }}
                  </p>
                  <h2 class="section__title" [id]="section.id + '-title'">
                    {{ t(section.title) }}
                  </h2>
                  <p class="section__lead">{{ t(section.lead) }}</p>
                </div>
              </header>
              <dl class="items">
                @for (item of section.items; track item.title) {
                  @let keys = keysOf(item);
                  <div class="item">
                    <dt class="item__title">
                      {{ t(item.title) }}
                      @if (keys) {
                        <fg-keys [combo]="keys" />
                      }
                    </dt>
                    <dd class="item__text">
                      {{ t(item.text) }}
                      @if (item.link; as link) {
                        <a class="item__link" [routerLink]="link.url">
                          {{ t(link.label) }}
                          <fg-icon [icon]="icons.arrow" [size]="14" />
                        </a>
                      }
                    </dd>
                  </div>
                }
              </dl>
            </section>
          } @empty {
            <div class="empty" role="status">
              <fg-icon [icon]="icons.none" [size]="24" />
              <p>
                {{
                  t('Nothing in the guide matches “{query}”.', {
                    query: query(),
                  })
                }}
              </p>
            </div>
          }
          <p class="credits">
            {{
              t('Freagram is built on open-source software, including Mermaid.')
            }}
            <a href="/3rdpartylicenses.txt">{{ t('Open-source licenses') }}</a>
            <a routerLink="/privacy">{{ t('Privacy policy') }}</a>
          </p>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .guide {
      max-width: 72rem;
      margin: 0 auto;
      padding: var(--fg-space-8) var(--fg-space-6) var(--fg-space-12, 6rem);
    }

    .guide__kicker {
      color: var(--fg-primary);
    }

    .guide__title {
      margin-top: var(--fg-space-1);
      font-size: var(--fg-text-3xl, 2.25rem);
      font-weight: 800;
      line-height: 1.1;
    }

    .guide__lead {
      max-width: 40rem;
      margin-top: var(--fg-space-3);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-lg);
    }

    .guide__search {
      position: relative;
      max-width: 28rem;
      margin-top: var(--fg-space-6);

      fg-icon {
        position: absolute;
        top: 50%;
        left: var(--fg-space-3);
        color: var(--fg-text-subtle);
        transform: translateY(-50%);
        pointer-events: none;
      }

      .fg-input {
        width: 100%;
        padding-left: calc(var(--fg-space-3) * 2 + 1rem);
      }
    }

    .guide__layout {
      display: grid;
      grid-template-columns: 15rem minmax(0, 1fr);
      gap: var(--fg-space-10, 2.5rem);
      align-items: start;
      margin-top: var(--fg-space-8);
    }

    .toc {
      position: sticky;
      top: var(--fg-space-6);
      display: grid;
      gap: var(--fg-space-2);
    }

    .toc__title {
      color: var(--fg-text-subtle);
    }

    .toc__list {
      display: grid;
      border-top: 1px solid var(--fg-border);
    }

    .toc__link {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      padding: var(--fg-space-2) var(--fg-space-1);
      border-bottom: 1px solid var(--fg-border);
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      text-decoration: none;

      &:hover,
      &:focus-visible {
        background: var(--fg-surface-2);
        color: var(--fg-text);
      }
    }

    .toc__shortcuts {
      justify-content: space-between;
      margin-top: var(--fg-space-3);
    }

    .content {
      display: grid;
      gap: var(--fg-space-6);
      min-width: 0;
    }

    .section {
      border: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-surface);
      scroll-margin-top: var(--fg-space-6);
    }

    .section__header {
      display: flex;
      gap: var(--fg-space-4);
      padding: var(--fg-space-5);
      border-bottom: 1px solid var(--fg-border);
    }

    .section__icon {
      display: grid;
      flex: none;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border: 1px solid var(--fg-primary);
      background: var(--fg-surface-2);
      color: var(--fg-primary);
    }

    .section__number {
      color: var(--fg-text-subtle);
    }

    .section__title {
      font-size: var(--fg-text-xl);
      font-weight: 700;
    }

    .section__lead {
      margin-top: var(--fg-space-1);
      color: var(--fg-text-muted);
    }

    .items {
      display: grid;
      margin: 0;
    }

    .item {
      display: grid;
      grid-template-columns: minmax(10rem, 16rem) minmax(0, 1fr);
      gap: var(--fg-space-2) var(--fg-space-5);
      padding: var(--fg-space-4) var(--fg-space-5);

      & + & {
        border-top: 1px solid var(--fg-border);
      }
    }

    .item__title {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--fg-space-2);
      align-self: start;
      color: var(--fg-text);
      font-weight: 600;
    }

    .item__text {
      margin: 0;
      color: var(--fg-text-muted);
      line-height: 1.6;
    }

    .item__link {
      display: inline-flex;
      align-items: center;
      gap: var(--fg-space-1);
      margin-left: var(--fg-space-1);
      color: var(--fg-primary);
      font-weight: 600;
      white-space: nowrap;
    }

    .credits {
      color: var(--fg-text-subtle);
      font-size: var(--fg-text-sm);

      a {
        margin-left: var(--fg-space-1);
        color: var(--fg-primary);
        font-weight: 600;
      }
    }

    .empty {
      display: grid;
      justify-items: center;
      gap: var(--fg-space-2);
      padding: var(--fg-space-10, 2.5rem);
      border: 1px dashed var(--fg-border);
      color: var(--fg-text-muted);
    }

    @media (max-width: 900px) {
      .guide {
        padding-inline: var(--fg-space-4);
      }

      .guide__layout {
        grid-template-columns: minmax(0, 1fr);
      }

      .toc {
        position: static;
      }

      .item {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class GuidePage {
  protected readonly t = inject(I18n).t;
  protected readonly shortcuts = inject(Shortcuts);
  protected readonly shortcutsDialog = inject(ShortcutsDialogService);
  protected readonly icons = {
    search: Search,
    none: SearchX,
    arrow: ArrowRight,
  };
  protected readonly query = signal('');

  /** The sections, with only the items that match the search. */
  protected readonly sections = computed(() => {
    const words = this.query()
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return GUIDE;
    const matches = (...texts: string[]) => {
      const haystack = texts
        .flatMap((text) => [text, this.t(text)])
        .join(' ')
        .toLowerCase();
      return words.every((word) => haystack.includes(word));
    };
    return GUIDE.map((section) => {
      if (matches(section.title, section.lead)) return section;
      return {
        ...section,
        items: section.items.filter((item) => matches(item.title, item.text)),
      };
    }).filter((section) => section.items.length > 0);
  });

  protected number(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  protected keysOf(item: GuideItem): string {
    return item.shortcut
      ? this.shortcuts.keys(item.shortcut)
      : (item.keys ?? '');
  }

  /** Scrolls to a section without changing the address the router owns. */
  protected jump(event: MouseEvent, id: string): void {
    event.preventDefault();
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }
}
