import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DIAGRAM_TEMPLATES, type DiagramTemplate } from '@freagram/shared';
import { File, FilePlus2, Search, TextQuote, X } from 'lucide';
import { firstValueFrom } from 'rxjs';
import { Icon } from '../../core/ui/icon';
import { KIND_ICONS } from '../../core/ui/kind-icon';
import { focusOrigin } from '../../core/ui/dialog-focus';
import { I18n } from '../../core/i18n/i18n.service';

/**
 * `template: null` means "start blank": with a small flowchart, or with
 * nothing at all when `empty` is set. `visualize` asks to draw it from the
 * person's own text instead (see VisualizeDialog).
 */
export interface TemplateChoice {
  template: DiagramTemplate | null;
  empty?: boolean;
  visualize?: boolean;
}

@Component({
  selector: 'fg-template-gallery',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fg-dialog gallery">
      <div class="fg-dialog__header">
        <div>
          <h2 class="fg-dialog__title" id="gallery-title">
            {{ t('New diagram') }}
          </h2>
          <p class="gallery__lead" id="gallery-lead">
            {{
              t(
                'Start blank or from a template — one for every Mermaid diagram type.'
              )
            }}
          </p>
        </div>
        <button
          type="button"
          class="fg-btn fg-btn--ghost fg-btn--icon"
          [attr.aria-label]="t('Close')"
          (click)="ref.close()"
        >
          <fg-icon [icon]="icons.close" />
        </button>
      </div>

      <div class="gallery__search">
        <fg-icon [icon]="icons.search" />
        <label class="fg-visually-hidden" for="template-search">{{
          t('Search templates')
        }}</label>
        <input
          #searchField
          id="template-search"
          class="fg-input"
          type="search"
          [placeholder]="t('Search templates')"
          autocomplete="off"
          [value]="query()"
          (input)="query.set(searchField.value)"
        />
      </div>

      <div class="fg-dialog__body gallery__body">
        <ul class="gallery__grid" role="list">
          @if (!query().trim()) {
            <li>
              <button
                type="button"
                class="template template--blank"
                (click)="chooseVisualize()"
              >
                <span class="template__icon"
                  ><fg-icon [icon]="icons.text" [size]="20"
                /></span>
                <span class="template__name">{{ t('From your text') }}</span>
                <span class="template__description">{{
                  t(
                    'Paste text or a picture, and pick from diagrams the assistant draws of it.'
                  )
                }}</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                class="template template--blank"
                (click)="choose(null)"
              >
                <span class="template__icon"
                  ><fg-icon [icon]="icons.blank" [size]="20"
                /></span>
                <span class="template__name">{{ t('Blank diagram') }}</span>
                <span class="template__description">{{
                  t('A small flowchart to start from.')
                }}</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                class="template template--blank"
                (click)="chooseEmpty()"
              >
                <span class="template__icon"
                  ><fg-icon [icon]="icons.empty" [size]="20"
                /></span>
                <span class="template__name">{{ t('Empty diagram') }}</span>
                <span class="template__description">{{
                  t('Nothing on it at all: a flowchart to fill from scratch.')
                }}</span>
              </button>
            </li>
          }
          @for (template of matches(); track template.id) {
            <li>
              <button type="button" class="template" (click)="choose(template)">
                <span class="template__icon"
                  ><fg-icon [icon]="kindIcons[template.kind]" [size]="20"
                /></span>
                <span class="template__name">{{ t(template.name) }}</span>
                <span class="template__description">{{
                  t(template.description)
                }}</span>
              </button>
            </li>
          } @empty {
            <li class="gallery__empty">
              {{ t('No template matches “{query}”.', { query: query() }) }}
            </li>
          }
        </ul>
      </div>
    </div>
  `,
  styles: `
    .gallery {
      height: min(40rem, calc(100dvh - 2rem));
    }

    .gallery__lead {
      margin-top: var(--fg-space-1);
      color: var(--fg-text-muted);
    }

    .gallery__search {
      position: relative;
      margin: var(--fg-space-4) var(--fg-space-5) 0;

      fg-icon {
        position: absolute;
        top: 50%;
        left: var(--fg-space-3);
        color: var(--fg-text-subtle);
        transform: translateY(-50%);
        pointer-events: none;
      }

      .fg-input {
        padding-left: calc(var(--fg-space-3) * 2 + 1rem);
      }
    }

    .gallery__body {
      flex: 1;
      padding-bottom: var(--fg-space-5);
    }

    .gallery__grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr));
      gap: var(--fg-space-3);
      margin: 0;
      padding: 0;
    }

    .gallery__empty {
      grid-column: 1 / -1;
      padding: var(--fg-space-8) 0;
      color: var(--fg-text-muted);
      text-align: center;
    }

    // A template is a ruled cell. The one under the pointer is printed in
    // negative, like everything that is chosen.
    .template {
      display: grid;
      gap: var(--fg-space-1);
      align-content: start;
      width: 100%;
      height: 100%;
      padding: var(--fg-space-3);
      border: 1px solid var(--fg-border-strong);
      background: var(--fg-surface);
      color: var(--fg-text);
      text-align: left;
      cursor: pointer;
      transition:
        border-color var(--fg-duration-fast) var(--fg-ease),
        background-color var(--fg-duration-fast) var(--fg-ease),
        color var(--fg-duration-fast) var(--fg-ease);

      &:hover {
        border-color: var(--fg-primary);
        background: var(--fg-primary);
        color: var(--fg-on-primary);

        .template__icon {
          border-color: currentColor;
          background: none;
          color: inherit;
        }

        .template__description {
          color: inherit;
        }
      }

      &--blank {
        border-style: dashed;
        border-color: var(--fg-rule);
      }
    }

    .template__icon {
      display: grid;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      margin-bottom: var(--fg-space-1);
      border: 1.5px solid var(--fg-rule);
      background: var(--fg-primary-soft);
      color: var(--fg-primary);
    }

    .template__name {
      font-size: var(--fg-text-lg);
      font-weight: 700;
    }

    .template__description {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }
  `,
})
export class TemplateGallery {
  protected readonly t = inject(I18n).t;
  protected readonly ref = inject<DialogRef<TemplateChoice>>(DialogRef);
  protected readonly templates =
    inject<readonly DiagramTemplate[] | null>(DIALOG_DATA, {
      optional: true,
    }) ?? DIAGRAM_TEMPLATES;

  protected readonly icons = {
    close: X,
    search: Search,
    blank: FilePlus2,
    empty: File,
    text: TextQuote,
  };
  protected readonly kindIcons = KIND_ICONS;
  protected readonly query = signal('');
  protected readonly matches = computed(() => {
    const query = this.query().trim().toLowerCase();
    if (!query) return this.templates;
    return this.templates.filter((template) =>
      `${template.name} ${template.description} ${template.kind} ${this.t(template.name)} ${this.t(template.description)}`
        .toLowerCase()
        .includes(query),
    );
  });

  protected choose(template: DiagramTemplate | null): void {
    this.ref.close({ template });
  }

  protected chooseVisualize(): void {
    this.ref.close({ template: null, visualize: true });
  }

  protected chooseEmpty(): void {
    this.ref.close({ template: null, empty: true });
  }
}

@Injectable({ providedIn: 'root' })
export class TemplateGalleryService {
  private readonly dialog = inject(Dialog);

  /** Resolves to the choice, or undefined if the gallery was dismissed. */
  open(): Promise<TemplateChoice | undefined> {
    const ref = this.dialog.open<TemplateChoice>(TemplateGallery, {
      backdropClass: 'fg-dialog-backdrop',
      panelClass: ['fg-dialog-panel', 'fg-dialog-panel--wide'],
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'gallery-title',
      ariaDescribedBy: 'gallery-lead',
      autoFocus: '#template-search',
    });
    return firstValueFrom(ref.closed);
  }
}
