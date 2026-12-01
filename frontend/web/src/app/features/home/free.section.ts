import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowRight } from 'lucide';
import { Icon } from '../../core/ui/icon';
import { I18n } from '../../core/i18n/i18n.service';

/**
 * The last sheet of the homepage: what Freagram costs and where its limits
 * are, set as the schedule a drawing set closes with.
 */
@Component({
  selector: 'fg-home-free',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fg-film fg-sheet' },
  template: `
    <section class="free" aria-labelledby="free-title">
      <div class="text">
        <h2 id="free-title" class="title">{{ t('Free, and not a trial') }}</h2>
        <p>
          {{
            t(
              'No paid tier, no limit on diagrams, lines or collaborators. The only limits are there against abuse: 1 MB per diagram, and rate limits.'
            )
          }}
        </p>
        <a class="fg-btn fg-btn--primary fg-btn--lg start" routerLink="/login">
          {{ t('Start a diagram') }}
          <fg-icon [icon]="icons.arrow" [size]="18" />
        </a>
      </div>
      <table class="schedule">
        <caption class="fg-visually-hidden">
          {{
            t('What Freagram costs, and its limits')
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col" class="fg-lettering">{{ t('Item') }}</th>
            <th scope="col" class="fg-lettering">{{ t('Limit') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{{ t('Price') }}</th>
            <td>{{ t('Free') }}</td>
          </tr>
          <tr>
            <th scope="row">{{ t('Diagrams') }}</th>
            <td>{{ t('No limit') }}</td>
          </tr>
          <tr>
            <th scope="row">{{ t('Lines in a diagram') }}</th>
            <td>{{ t('No limit') }}</td>
          </tr>
          <tr>
            <th scope="row">{{ t('Collaborators') }}</th>
            <td>{{ t('No limit') }}</td>
          </tr>
          <tr class="bound">
            <th scope="row">{{ t('Size of one diagram') }}</th>
            <td>
              {{ t('1 MB') }} <span>{{ t('against abuse') }}</span>
            </td>
          </tr>
          <tr class="bound">
            <th scope="row">{{ t('Requests') }}</th>
            <td>
              {{ t('Rate limited') }} <span>{{ t('against abuse') }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
    <span class="fg-sheet__mark fg-lettering" aria-hidden="true">{{
      t('Sheet 04 / 04')
    }}</span>
  `,
  styles: `
    :host {
      display: block;
    }

    .free {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      align-items: center;
      gap: var(--fg-space-12);
      padding: var(--fg-sheet-pad);
    }

    .text {
      display: grid;
      justify-items: start;
      gap: var(--fg-space-5);

      p {
        max-width: 30rem;
        color: var(--fg-text-muted);
        font-size: var(--fg-text-lg);
        line-height: 1.5;
      }
    }

    .title {
      color: var(--fg-primary);
      font-family: var(--fg-font-display);
      font-size: clamp(2.5rem, 1.6rem + 2.6vw, 4rem);
      font-weight: 700;
      line-height: 0.95;
    }

    .start {
      min-height: 3.5rem;
      padding-inline: var(--fg-space-6);

      fg-icon {
        transition: transform var(--fg-duration) var(--fg-ease);
      }

      &:hover fg-icon {
        transform: translateX(4px);
      }
    }

    // A schedule, as drawings list their parts: ruled in ink.
    .schedule {
      width: 100%;
      border: var(--fg-rule-width) solid var(--fg-rule);
      border-collapse: collapse;
      background: var(--fg-surface);
      font-size: var(--fg-text-lg);

      th,
      td {
        padding: var(--fg-space-3) var(--fg-space-5);
        border-top: 1px solid var(--fg-border);
        text-align: left;
      }

      thead th {
        border-top: 0;
        border-bottom: var(--fg-rule-width) solid var(--fg-rule);
        color: var(--fg-primary);
      }

      tbody th {
        font-weight: 400;
      }

      td {
        border-left: var(--fg-rule-width) solid var(--fg-rule);
        font-family: var(--fg-font-display);
        font-size: var(--fg-text-2xl);
        font-weight: 700;
        line-height: 1.1;
        white-space: nowrap;

        span {
          margin-left: var(--fg-space-2);
          color: var(--fg-text-muted);
          font-family: var(--fg-font-sans);
          font-size: var(--fg-text-sm);
          font-weight: 400;
        }
      }
    }

    @media (max-width: 60rem) {
      .free {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--fg-space-8);
      }
    }

    @media (max-width: 30rem) {
      .schedule {
        font-size: var(--fg-text-md);

        th,
        td {
          padding-inline: var(--fg-space-3);
        }

        td {
          font-size: var(--fg-text-xl);
          white-space: normal;
        }

        td span {
          display: block;
          margin-left: 0;
        }
      }
    }
  `,
})
export class HomeFree {
  protected readonly t = inject(I18n).t;
  protected readonly icons = { arrow: ArrowRight };
}
