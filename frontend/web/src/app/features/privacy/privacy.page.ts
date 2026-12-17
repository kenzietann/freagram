import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PRIVACY_POLICY_VERSION } from '@freagram/shared';
import { I18n } from '../../core/i18n/i18n.service';
import { LanguagePicker } from '../../core/i18n/language-picker';
import { Logo } from '../../core/ui/logo';
import { PRIVACY_CONTACT, PRIVACY_POLICY } from './privacy-content';

/**
 * The privacy policy: open to everyone, signed in or not, so that it can be
 * read before an account exists (the sign-up box links here).
 */
@Component({
  selector: 'fg-privacy-page',
  imports: [LanguagePicker, Logo, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="top">
        <a
          class="top__brand"
          routerLink="/"
          [attr.aria-label]="t('Freagram, home')"
        >
          <fg-logo [size]="28" [wordmark]="true" />
        </a>
        <fg-language-picker class="top__language" [quiet]="true" />
      </header>

      <main class="sheet">
        <p class="kicker fg-lettering">Freagram</p>
        <h1 class="title">{{ t('Privacy policy') }}</h1>
        <p class="effective">
          {{ t('In effect from {date}', { date: effective() }) }}
        </p>
        <p class="lead">
          {{
            t(
              'What Freagram keeps about you, why, and what you can do about it, in plain words.'
            )
          }}
        </p>

        @for (section of sections; track section.id; let index = $index) {
          <section
            class="section"
            [attr.aria-labelledby]="'privacy-' + section.id"
          >
            <h2 class="section__title" [id]="'privacy-' + section.id">
              <span class="section__number" aria-hidden="true">{{
                index + 1
              }}</span>
              {{ t(section.title) }}
            </h2>
            @for (paragraph of section.paragraphs ?? []; track $index) {
              <p>{{ t(paragraph, { email: contact }) }}</p>
            }
            @if (section.items; as items) {
              <dl class="items">
                @for (item of items; track item.term) {
                  <div class="item">
                    <dt>{{ t(item.term) }}</dt>
                    <dd>{{ t(item.text, { email: contact }) }}</dd>
                  </div>
                }
              </dl>
            }
            @for (paragraph of section.after ?? []; track $index) {
              <p>{{ t(paragraph, { email: contact }) }}</p>
            }
          </section>
        }

        <p class="contact">
          {{ t('Questions or requests about your data:') }}
          <a [href]="'mailto:' + contact">{{ contact }}</a>
        </p>
      </main>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .page {
      min-height: 100dvh;
      background: var(--fg-table);
    }

    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--fg-space-4);
      height: var(--fg-space-16);
      padding-inline: clamp(var(--fg-space-5), 5vw, var(--fg-space-16));
    }

    // (On the table the page lies on, as on the sign-in page.)
    .top__language {
      color: var(--fg-on-table);
    }

    .top__brand {
      display: inline-flex;
      color: var(--fg-on-table);
      text-decoration: none;

      fg-logo {
        color: inherit;
      }
    }

    .sheet {
      width: min(100% - 2 * var(--fg-space-4), 46rem);
      margin: var(--fg-space-4) auto var(--fg-space-16);
      padding: clamp(var(--fg-space-6), 5vw, var(--fg-space-12));
      border: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-surface);
      color: var(--fg-text-muted);
      line-height: 1.7;
    }

    .kicker {
      color: var(--fg-primary);
    }

    .title {
      margin-top: var(--fg-space-1);
      color: var(--fg-text);
      font-size: var(--fg-text-3xl, 2.25rem);
      font-weight: 800;
      line-height: 1.1;
    }

    .effective {
      margin-top: var(--fg-space-2);
      color: var(--fg-text-subtle);
      font-size: var(--fg-text-sm);
    }

    .lead {
      margin-top: var(--fg-space-4);
      color: var(--fg-text);
      font-size: var(--fg-text-lg);
    }

    .section {
      display: grid;
      gap: var(--fg-space-3);
      margin-top: var(--fg-space-8);
      padding-top: var(--fg-space-6);
      border-top: 1px solid var(--fg-border);
    }

    .section__title {
      display: flex;
      align-items: baseline;
      gap: var(--fg-space-3);
      color: var(--fg-text);
      font-size: var(--fg-text-xl);
      font-weight: 700;
      line-height: 1.3;
    }

    .section__number {
      color: var(--fg-text-subtle);
      font-family: var(--fg-font-mono);
      font-size: var(--fg-text-sm);
      font-variant-numeric: tabular-nums;
    }

    .items {
      display: grid;
      margin: 0;
    }

    .item {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) minmax(0, 1fr);
      gap: var(--fg-space-1) var(--fg-space-5);
      padding: var(--fg-space-3) 0;

      & + & {
        border-top: 1px solid var(--fg-border);
      }

      dt {
        color: var(--fg-text);
        font-weight: 600;
      }

      dd {
        margin: 0;
      }
    }

    .contact {
      margin-top: var(--fg-space-10, 2.5rem);
      padding-top: var(--fg-space-6);
      border-top: 1px solid var(--fg-border);
      color: var(--fg-text);

      a {
        color: var(--fg-primary);
        font-weight: 600;
      }
    }

    @media (max-width: 640px) {
      .item {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class PrivacyPage {
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly sections = PRIVACY_POLICY;
  protected readonly contact = PRIVACY_CONTACT;

  /** The version is the date it took effect, written the reader's way. */
  protected readonly effective = computed(() =>
    new Intl.DateTimeFormat(this.i18n.tag(), {
      dateStyle: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${PRIVACY_POLICY_VERSION}T00:00:00Z`)),
  );
}
