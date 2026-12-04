import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { DiagramSummaryDto, FolderDto } from '@freagram/shared';
import { Folder } from 'lucide';
import { I18n } from '../../core/i18n/i18n.service';
import { Icon } from '../../core/ui/icon';
import { TimeAgoPipe } from '../../core/ui/time-ago.pipe';
import type { DashboardLayout } from './dashboard.store';

/**
 * The diagrams of one folder in "All diagrams": a stack of sheets, the
 * latest one on top. It opens the folder.
 */
@Component({
  selector: 'fg-folder-stack',
  imports: [RouterLink, Icon, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'is-stack',
    '[class.is-list]': 'layout() === "list"',
  },
  template: `
    @let top = diagrams()[0];
    <div class="preview" aria-hidden="true">
      @if (pictureFailed()) {
        <pre class="preview__code">{{ top.excerpt }}</pre>
      } @else {
        <img
          class="preview__picture"
          [class.is-loaded]="pictureLoaded()"
          [src]="pictureUrl()"
          alt=""
          loading="lazy"
          decoding="async"
          draggable="false"
          (load)="pictureLoaded.set(true)"
          (error)="pictureFailed.set(true)"
        />
      }
      <span class="preview__tabs">
        <span class="preview__kind fg-lettering">{{ t('Folder') }}</span>
        <span class="preview__parts fg-lettering">{{ countLabel() }}</span>
      </span>
    </div>

    <div class="body">
      <span class="kind-icon" aria-hidden="true"
        ><fg-icon [icon]="icons.folder"
      /></span>
      <div class="text">
        <!-- The link stretches over the whole card (see ::after in the styles). -->
        <a
          class="title title--link"
          [routerLink]="['/folder', folder().id]"
          [attr.aria-label]="
            t('Folder {name}: {count}', {
              name: folder().name,
              count: countLabel(),
            })
          "
          >{{ folder().name }}</a
        >
        <span class="meta">
          <span>{{
            t('edited {when}', { when: top.updatedAt | timeAgo })
          }}</span>
          <span class="meta__parts">{{ countLabel() }}</span>
          <span class="meta__latest">{{ top.title }}</span>
        </span>
      </div>
    </div>
  `,
  styleUrl: './diagram-card.scss',
})
export class FolderStack {
  protected readonly t = inject(I18n).t;
  readonly folder = input.required<FolderDto>();
  /** Its diagrams that are loaded, the latest first. */
  readonly diagrams = input.required<DiagramSummaryDto[]>();
  readonly count = input.required<number>();
  readonly layout = input<DashboardLayout>('grid');

  protected readonly icons = { folder: Folder };

  protected readonly countLabel = computed(() =>
    this.t(this.count() === 1 ? '{n} diagram' : '{n} diagrams', {
      n: this.count(),
    }),
  );
  protected readonly pictureUrl = computed(() => {
    const { id, updatedAt } = this.diagrams()[0];
    const query = new URLSearchParams({ format: 'svg', v: updatedAt });
    return `/api/v1/diagrams/${id}/render?${query}`;
  });
  protected readonly pictureLoaded = signal(false);
  protected readonly pictureFailed = signal(false);

  constructor() {
    effect(() => {
      this.pictureUrl();
      this.pictureLoaded.set(false);
      this.pictureFailed.set(false);
    });
  }
}
