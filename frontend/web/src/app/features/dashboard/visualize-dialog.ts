import { Dialog, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injectable,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  DEFAULT_DIAGRAM_LAYOUT,
  DEFAULT_DIAGRAM_THEME,
  type DiagramStyle,
  themeMeta,
} from '@freagram/shared';
import { ArrowLeft, ImagePlus, RotateCcw, X } from 'lucide';
import { firstValueFrom } from 'rxjs';
import {
  type AskOptions,
  AssistantError,
  DiagramAssistant,
  FIX_PROMPT,
} from '../../core/ai/assistant';
import { AiSettings } from '../../core/ai/ai-settings';
import {
  type Picture,
  PictureError,
  firstPicture,
  readPicture,
} from '../../core/ai/picture';
import {
  MAX_VISUALIZE_TEXT,
  VISUAL_KINDS,
  type VisualKind,
  titleFromText,
  visualizePrompt,
} from '../../core/ai/visualize';
import { I18n } from '../../core/i18n/i18n.service';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../core/mermaid/mermaid-renderer';
import { focusOrigin } from '../../core/ui/dialog-focus';
import { Icon } from '../../core/ui/icon';

/** What was chosen: the new diagram's title and source. */
export interface VisualizeChoice {
  title: string;
  code: string;
}

type Candidate =
  | { kind: VisualKind; state: 'working' }
  | {
      kind: VisualKind;
      state: 'ready';
      code: string;
      drawing: RenderedDiagram;
    }
  | { kind: VisualKind; state: 'failed'; message: string }
  /** The assistant's reason this kind does not suit the text. */
  | { kind: VisualKind; state: 'unfit'; reason: string };

/** How the candidates are drawn: as a new diagram starts out. */
const STYLE: DiagramStyle = {
  theme: DEFAULT_DIAGRAM_THEME,
  layout: DEFAULT_DIAGRAM_LAYOUT,
};

/**
 * Puts a drawing on the page. It is an element Mermaid made (and DOMPurify
 * cleaned), not markup, so it is inserted as it is.
 */
@Component({
  selector: 'fg-drawing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: `
    :host {
      display: grid;
      place-items: center;
      overflow: hidden;
    }
  `,
})
class Drawing {
  readonly svg = input.required<SVGSVGElement>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    effect(() => {
      const drawing = this.svg();
      // As large as fits, and no larger than it is.
      drawing.style.width = 'auto';
      drawing.style.height = 'auto';
      drawing.style.maxWidth = '100%';
      drawing.style.maxHeight = '100%';
      this.host.nativeElement.replaceChildren(drawing);
    });
  }
}

@Component({
  selector: 'fg-visualize-dialog',
  imports: [Icon, Drawing, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fg-dialog visualize">
      <div class="fg-dialog__header">
        <div>
          <h2 class="fg-dialog__title" id="visualize-title">
            {{ t('Diagram from your text') }}
          </h2>
          <p class="visualize__lead" id="visualize-lead">
            @if (candidates().length === 0) {
              {{
                t(
                  'Paste notes or an article, add a picture of a whiteboard or a sketch, or say what to draw, such as “an ER diagram of a library’s loans”. The assistant draws it in several ways, and you pick the one that says it best.'
                )
              }}
            } @else {
              {{ t('Pick the drawing that says it best.') }}
            }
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

      @if (candidates().length === 0) {
        <div class="fg-dialog__body">
          <label class="fg-visually-hidden" for="visualize-text">{{
            t('Your text')
          }}</label>
          <textarea
            #textField
            id="visualize-text"
            class="fg-textarea visualize__text"
            [placeholder]="t('Paste or write your text here')"
            [value]="text()"
            (input)="text.set(textField.value)"
            (paste)="pasted($event)"
            (dragover)="$event.preventDefault()"
            (drop)="dropped($event)"
            (keydown.control.enter)="draw()"
            (keydown.meta.enter)="draw()"
          ></textarea>
          <div class="visualize__picture">
            @if (picture(); as chosen) {
              <figure class="picture">
                <img
                  class="picture__image"
                  [src]="chosen.preview"
                  [alt]="t('The picture to draw from')"
                />
                <button
                  type="button"
                  class="fg-btn fg-btn--ghost fg-btn--icon picture__remove"
                  [attr.aria-label]="t('Remove the picture')"
                  (click)="picture.set(null)"
                >
                  <fg-icon [icon]="icons.close" />
                </button>
              </figure>
            }
            <input
              #pictureField
              type="file"
              accept="image/*"
              class="fg-visually-hidden"
              tabindex="-1"
              aria-hidden="true"
              (change)="chosen(pictureField)"
            />
            <button
              type="button"
              class="fg-btn fg-btn--ghost visualize__add"
              (click)="pictureField.click()"
            >
              <fg-icon [icon]="icons.picture" />
              {{ picture() ? t('Use another picture') : t('Add a picture') }}
            </button>
            @if (!picture()) {
              <span class="visualize__hint">{{
                t('or paste or drop one into the text box')
              }}</span>
            }
          </div>
          <p class="visualize__count" [class.is-over]="tooLong()">
            {{
              t('{count} of {max} characters', {
                count: text().length.toLocaleString(),
                max: max.toLocaleString(),
              })
            }}
          </p>
          @if (problem(); as problem) {
            <p class="fg-notice fg-notice--danger" role="alert">
              {{ problem }}
              @if (!settings.hasKey()) {
                <a routerLink="/settings/ai" (click)="ref.close()">{{
                  t('Add a key in Settings')
                }}</a>
              }
            </p>
          }
        </div>
        <div class="fg-dialog__footer">
          <p class="visualize__note">
            {{
              t(
                'Uses your own {provider} key. Freagram never sees your text.',
                {
                  provider: settings.providerInfo().name,
                }
              )
            }}
          </p>
          <button
            type="button"
            class="fg-btn fg-btn--primary"
            [disabled]="(text().trim() === '' && !picture()) || tooLong()"
            (click)="draw()"
          >
            {{ t('Draw it') }}
          </button>
        </div>
      } @else {
        <div class="fg-dialog__body">
          <ul class="visualize__grid" role="list">
            @for (candidate of candidates(); track candidate.kind.id) {
              <li class="candidate">
                <span class="candidate__label">{{
                  t(candidate.kind.label)
                }}</span>
                @switch (candidate.state) {
                  @case ('working') {
                    <div class="candidate__body candidate__body--working">
                      <span class="fg-spinner" aria-hidden="true"></span>
                      <span>{{ t('Drawing…') }}</span>
                    </div>
                  }
                  @case ('ready') {
                    <button
                      type="button"
                      class="candidate__body candidate__pick"
                      [style.background]="background"
                      [attr.aria-label]="
                        t('Use the {kind}', { kind: t(candidate.kind.label) })
                      "
                      (click)="choose(candidate.code)"
                    >
                      <fg-drawing
                        class="candidate__drawing"
                        [svg]="candidate.drawing.svg"
                      />
                    </button>
                  }
                  @case ('failed') {
                    <p class="candidate__body candidate__body--failed">
                      {{ candidate.message }}
                    </p>
                  }
                  @case ('unfit') {
                    <div class="candidate__body candidate__body--failed">
                      <p class="candidate__unfit">
                        <span class="candidate__unfit-title">{{
                          picture()
                            ? t('Not a fit for this picture')
                            : t('Not a fit for this text')
                        }}</span>
                        <span>{{ candidate.reason }}</span>
                      </p>
                    </div>
                  }
                }
              </li>
            }
          </ul>
        </div>
        <div class="fg-dialog__footer">
          <button type="button" class="fg-btn" (click)="back()">
            <fg-icon [icon]="icons.back" />
            {{ t('Change the text') }}
          </button>
          <button
            type="button"
            class="fg-btn"
            [disabled]="working()"
            (click)="draw()"
          >
            <fg-icon [icon]="icons.again" />
            {{ t('Draw again') }}
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .visualize {
      max-height: min(46rem, calc(100dvh - 2rem));
    }

    .visualize__lead {
      margin-top: var(--fg-space-1);
      color: var(--fg-text-muted);
    }

    .visualize__text {
      min-height: 14rem;
      resize: vertical;
    }

    .visualize__picture {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--fg-space-2) var(--fg-space-3);
    }

    .visualize__hint {
      color: var(--fg-text-subtle);
      font-size: var(--fg-text-sm);
    }

    .picture {
      position: relative;
      margin: 0;
      border: 1px solid var(--fg-border-strong);
      background: var(--fg-surface);
      line-height: 0;
    }

    .picture__image {
      display: block;
      max-width: 9rem;
      max-height: 6rem;
      object-fit: contain;
    }

    .picture__remove {
      position: absolute;
      inset-block-start: 2px;
      inset-inline-end: 2px;
      background: var(--fg-surface);
    }

    .visualize__count {
      justify-self: end;
      color: var(--fg-text-subtle);
      font-size: var(--fg-text-sm);
      font-variant-numeric: tabular-nums;

      &.is-over {
        color: var(--fg-danger);
      }
    }

    .visualize__note {
      margin-right: auto;
      align-self: center;
      color: var(--fg-text-subtle);
      font-size: var(--fg-text-sm);
    }

    .visualize__grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
      gap: var(--fg-space-3);
      margin: 0;
      padding: 0;
    }

    .candidate {
      display: grid;
      grid-template-rows: auto 1fr;
      gap: var(--fg-space-2);
      min-width: 0;
    }

    .candidate__label {
      color: var(--fg-text);
      font-weight: 700;
    }

    .candidate__body {
      display: grid;
      place-items: center;
      height: 14rem;
      margin: 0;
      padding: var(--fg-space-3);
      border: 1px solid var(--fg-border-strong);
      background: var(--fg-surface);

      &--working {
        grid-auto-flow: column;
        gap: var(--fg-space-2);
        place-content: center;
        color: var(--fg-text-muted);
      }

      &--failed {
        border-style: dashed;
        color: var(--fg-text-muted);
        font-size: var(--fg-text-sm);
        text-align: center;
      }
    }

    .candidate__unfit {
      display: grid;
      gap: var(--fg-space-1);
      margin: 0;
      max-height: 100%;
      overflow: auto;
    }

    .candidate__unfit-title {
      color: var(--fg-text);
      font-weight: 600;
    }

    .candidate__pick {
      width: 100%;
      cursor: pointer;
      transition: border-color var(--fg-duration-fast) var(--fg-ease);

      &:hover,
      &:focus-visible {
        border-color: var(--fg-primary);
        outline: 2px solid var(--fg-primary);
        outline-offset: -2px;
      }
    }

    .candidate__drawing {
      width: 100%;
      height: 100%;
    }
  `,
})
export class VisualizeDialog {
  protected readonly t = inject(I18n).t;
  protected readonly ref = inject<DialogRef<VisualizeChoice>>(DialogRef);
  protected readonly settings = inject(AiSettings);
  private readonly assistant = inject(DiagramAssistant);
  private readonly renderer = inject(MermaidRenderer);

  protected readonly icons = {
    close: X,
    back: ArrowLeft,
    again: RotateCcw,
    picture: ImagePlus,
  };
  protected readonly max = MAX_VISUALIZE_TEXT;
  protected readonly background = themeMeta(STYLE.theme).background;

  protected readonly text = signal('');
  /** A picture to draw from, made ready to send. */
  protected readonly picture = signal<Picture | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly candidates = signal<readonly Candidate[]>([]);
  protected readonly tooLong = computed(
    () => this.text().length > MAX_VISUALIZE_TEXT,
  );
  protected readonly working = computed(() =>
    this.candidates().some((candidate) => candidate.state === 'working'),
  );

  /** Stops what is still being drawn, when started again or closed. */
  private running: AbortController | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.running?.abort());
  }

  protected pasted(event: ClipboardEvent): void {
    const file = firstPicture(event.clipboardData?.items ?? []);
    if (!file) return;
    event.preventDefault();
    void this.usePicture(file);
  }

  protected dropped(event: DragEvent): void {
    const file = firstPicture(event.dataTransfer?.items ?? []);
    if (!file) return;
    event.preventDefault();
    void this.usePicture(file);
  }

  protected chosen(field: HTMLInputElement): void {
    const file = field.files?.[0];
    field.value = '';
    if (file) void this.usePicture(file);
  }

  private async usePicture(file: File): Promise<void> {
    this.problem.set(null);
    try {
      this.picture.set(await readPicture(file));
    } catch (error) {
      const reason = error instanceof PictureError ? error.reason : null;
      this.problem.set(
        reason === 'not-a-picture'
          ? this.t('That file is not a picture.')
          : reason === 'too-large'
            ? this.t('That picture is too large. Use one under 25 MB.')
            : this.t('That picture could not be read. Try another one.'),
      );
    }
  }

  protected draw(): void {
    const text = this.text().trim();
    const picture = this.picture();
    if ((text === '' && !picture) || this.tooLong()) return;
    const key = this.settings.key();
    if (!key) {
      this.problem.set(
        this.t(
          'Add your {provider} API key in Settings to use the assistant.',
          {
            provider: this.settings.providerInfo().name,
          },
        ),
      );
      return;
    }
    this.problem.set(null);
    this.running?.abort();
    const control = new AbortController();
    this.running = control;
    this.candidates.set(
      VISUAL_KINDS.map((kind) => ({ kind, state: 'working' as const })),
    );
    const options: AskOptions = {
      provider: this.settings.provider(),
      key,
      signal: control.signal,
    };
    for (const kind of VISUAL_KINDS) {
      void this.drawOne(text, picture, kind, options, control);
    }
  }

  protected back(): void {
    this.running?.abort();
    this.running = null;
    this.candidates.set([]);
  }

  protected choose(code: string): void {
    this.running?.abort();
    this.ref.close({
      title:
        titleFromText(this.text()) ||
        (this.picture() ? this.t('Diagram from a picture') : ''),
      code,
    });
  }

  private async drawOne(
    text: string,
    picture: Picture | null,
    kind: VisualKind,
    options: AskOptions,
    control: AbortController,
  ): Promise<void> {
    const model = this.settings.model();
    const settle = (candidate: Candidate) => {
      if (this.running !== control) return;
      this.candidates.update((all) =>
        all.map((one) => (one.kind.id === kind.id ? candidate : one)),
      );
    };
    try {
      let reply = await this.assistant.ask(
        {
          prompt: visualizePrompt(text, kind, picture !== null),
          ...(picture && {
            image: { mediaType: picture.mediaType, data: picture.data },
          }),
          code: '',
          error: null,
          model,
        },
        options,
      );
      if (reply.kind === 'message') {
        settle({ kind, state: 'unfit', reason: reply.text.trim() });
        return;
      }
      let drawn = await this.renderer.render(reply.code, STYLE);
      if (!drawn.ok) {
        // One chance to put the syntax right, as in the editor.
        const again = await this.assistant.ask(
          {
            prompt: FIX_PROMPT,
            code: reply.code,
            error: {
              message: [drawn.error.message, drawn.error.detail?.slice(0, 1500)]
                .filter(Boolean)
                .join('\n'),
              line: drawn.error.line,
            },
            model,
          },
          options,
        );
        if (again.kind === 'diagram') {
          reply = again;
          drawn = await this.renderer.render(reply.code, STYLE);
        }
      }
      if (drawn.ok) {
        settle({ kind, state: 'ready', code: reply.code, drawing: drawn });
      } else {
        settle({
          kind,
          state: 'failed',
          message: this.t('This one could not be drawn. Try drawing again.'),
        });
      }
    } catch (error) {
      if (error instanceof AssistantError && error.kind === 'stopped') return;
      settle({
        kind,
        state: 'failed',
        message:
          error instanceof AssistantError
            ? this.t(error.message, error.params)
            : this.t('The assistant failed unexpectedly. Try again.'),
      });
    }
  }
}

@Injectable({ providedIn: 'root' })
export class VisualizeService {
  private readonly dialog = inject(Dialog);

  /** Resolves to the chosen drawing, or undefined if it was dismissed. */
  open(): Promise<VisualizeChoice | undefined> {
    const ref = this.dialog.open<VisualizeChoice>(VisualizeDialog, {
      backdropClass: 'fg-dialog-backdrop',
      panelClass: ['fg-dialog-panel', 'fg-dialog-panel--wide'],
      restoreFocus: focusOrigin(),
      ariaLabelledBy: 'visualize-title',
      ariaDescribedBy: 'visualize-lead',
      autoFocus: '#visualize-text',
    });
    return firstValueFrom(ref.closed);
  }
}
