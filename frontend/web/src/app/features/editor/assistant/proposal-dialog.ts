import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { diffLines, diffStats, sameLines } from '@freagram/shared';
import { TriangleAlert, X } from 'lucide';
import { modelLabel } from '../../../core/ai/ai-settings';
import { Icon } from '../../../core/ui/icon';
import { EditorStore } from '../editor.store';
import { AssistantStore } from './assistant.store';
import { CodeDiff } from './code-diff';
import { I18n } from '../../../core/i18n/i18n.service';

const count = (value: number) => value.toLocaleString('en-US');

/**
 * What the assistant proposes, to be looked at before anything changes: the
 * code as a diff against the diagram as it is now, and the diagram it would
 * make. Accept makes it the diagram; anything else leaves the diagram alone.
 *
 * The comparison is always with the code as it is at this moment — if
 * somebody else edits the diagram while this is open, the diff shows what
 * accepting would do to their change too.
 */
@Component({
  selector: 'fg-proposal-dialog',
  imports: [Icon, CodeDiff],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (assistant.proposal(); as proposal) {
      <div class="fg-dialog">
        <div class="fg-dialog__header">
          <h2 class="fg-dialog__title" id="proposal-title">
            {{ t('Review the proposed change') }}
          </h2>
          <button
            type="button"
            class="fg-btn fg-btn--ghost fg-btn--icon"
            [attr.aria-label]="t('Close without changing the diagram')"
            (click)="assistant.reject()"
          >
            <fg-icon [icon]="icons.close" />
          </button>
        </div>

        <div class="fg-dialog__body">
          @if (proposal.note) {
            <p class="note">{{ proposal.note }}</p>
          }
          @if (changedSince()) {
            <!-- Somebody (this person, or a collaborator) has edited the
                 diagram since the assistant was asked. -->
            <div class="fg-notice fg-notice--info" role="status">
              <fg-icon [icon]="icons.warning" />
              <span>
                {{
                  t(
                    'The diagram has changed since this was asked for. The comparison below is with the diagram as it is now: accepting replaces those newer changes too.'
                  )
                }}
              </span>
            </div>
          }
          @if (proposal.error; as error) {
            <div class="fg-notice fg-notice--danger" role="alert">
              <fg-icon [icon]="icons.warning" />
              <span>
                {{
                  t(
                    'Mermaid cannot draw this proposal: {error} You can reject it, or accept it and correct the code yourself.',
                    { error: error.message }
                  )
                }}
              </span>
            </div>
          }

          <div class="panes">
            <section class="pane" aria-labelledby="proposal-code-title">
              <h3 class="pane__title" id="proposal-code-title">
                {{ t('Code') }}
                <span class="stats">
                  <span class="stats__added" aria-hidden="true"
                    >+{{ stats().added }}</span
                  >
                  <span class="stats__removed" aria-hidden="true"
                    >−{{ stats().removed }}</span
                  >
                  <span class="fg-visually-hidden">{{ summary() }}</span>
                </span>
              </h3>
              <fg-code-diff
                class="pane__content"
                [before]="editor.code()"
                [after]="proposal.code"
              />
            </section>

            <section class="pane" aria-labelledby="proposal-preview-title">
              <h3 class="pane__title" id="proposal-preview-title">
                {{ t('Preview') }}
              </h3>
              @if (proposal.rendered) {
                <div
                  #preview
                  class="pane__content preview"
                  role="img"
                  [attr.aria-label]="t('The diagram as proposed')"
                  [style.background]="editor.theme().background"
                ></div>
              } @else {
                <p class="pane__content preview preview--none">
                  {{
                    t(
                      'There is nothing to preview: the proposal does not draw.'
                    )
                  }}
                </p>
              }
            </section>
          </div>

          <p class="meta">
            {{
              t(
                'Written by {model} with your key: {in} tokens in, {out} out.',
                {
                  model: model(proposal.model),
                  in: number(proposal.usage.inputTokens),
                  out: number(proposal.usage.outputTokens),
                }
              )
            }}
          </p>
        </div>

        <div class="fg-dialog__footer">
          @if (!editor.editable()) {
            <p class="locked" role="status">
              {{
                t(
                  'This diagram can no longer be edited here, so the proposal cannot be applied.'
                )
              }}
            </p>
          }
          <button type="button" class="fg-btn" (click)="assistant.reject()">
            {{ t('Reject') }}
          </button>
          <button
            type="button"
            class="fg-btn fg-btn--primary"
            [disabled]="!editor.editable()"
            (click)="assistant.accept()"
          >
            {{ t('Accept') }}
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    .note {
      color: var(--fg-text);
      font-size: var(--fg-text-md);
    }

    .fg-notice fg-icon {
      flex: none;
      margin-top: 2px;
    }

    .fg-notice--danger fg-icon {
      color: var(--fg-danger);
    }

    .fg-notice--info fg-icon {
      color: var(--fg-primary);
    }

    .locked {
      margin-right: auto;
      align-self: center;
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .panes {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: var(--fg-space-4);
    }

    .pane {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--fg-space-2);
      min-width: 0;
    }

    .pane__title {
      display: flex;
      align-items: baseline;
      gap: var(--fg-space-3);
      color: var(--fg-text);
      font-size: var(--fg-text-sm);
      font-weight: 600;
    }

    .pane__content {
      height: min(24rem, 48dvh);
    }

    // (The diff scrolls inside itself.)
    fg-code-diff.pane__content {
      display: grid;
    }

    .stats {
      display: inline-flex;
      gap: var(--fg-space-2);
      font-family: var(--fg-font-mono);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }

    .stats__added {
      color: var(--fg-success);
    }

    .stats__removed {
      color: var(--fg-danger);
    }

    .preview {
      display: grid;
      place-items: center;
      padding: var(--fg-space-3);
      overflow: auto;
      border: 1px solid var(--fg-border);
      border-radius: var(--fg-radius-md);

      &--none {
        background: var(--fg-surface-2);
        color: var(--fg-text-muted);
        font-size: var(--fg-text-sm);
        text-align: center;
      }
    }

    .meta {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      font-variant-numeric: tabular-nums;
    }

    @media (max-width: 760px) {
      .panes {
        grid-template-columns: minmax(0, 1fr);
      }

      .pane__content {
        height: min(16rem, 32dvh);
      }
    }
  `,
})
export class ProposalDialog {
  protected readonly t = inject(I18n).t;
  protected readonly assistant = inject(AssistantStore);
  protected readonly editor = inject(EditorStore);

  protected readonly icons = { close: X, warning: TriangleAlert };
  protected readonly number = count;
  protected readonly model = modelLabel;

  private readonly preview = viewChild<ElementRef<HTMLElement>>('preview');

  /** Lines that come and go, against the diagram as it is right now. */
  protected readonly stats = computed(() => {
    const proposal = this.assistant.proposal();
    return proposal
      ? diffStats(diffLines(this.editor.code(), proposal.code))
      : { added: 0, removed: 0 };
  });

  /** Whether the diagram is no longer what the assistant was shown. */
  protected readonly changedSince = computed(() => {
    const proposal = this.assistant.proposal();
    return !!proposal && !sameLines(this.editor.code(), proposal.base);
  });

  /** The same in words, for those who do not see the colours. */
  protected readonly summary = computed(() => {
    const { added, removed } = this.stats();
    const lines = (n: number) => `${n} ${n === 1 ? 'line' : 'lines'}`;
    return `${lines(added)} added, ${lines(removed)} removed`;
  });

  constructor() {
    // The drawing is an element Mermaid made (and DOMPurify cleaned), not
    // markup: it is put where it belongs as it is.
    effect(() => {
      const holder = this.preview()?.nativeElement;
      const drawing = this.assistant.proposal()?.rendered?.svg;
      if (!holder || !drawing) return;
      // As large as fits, and no larger than it is.
      drawing.style.width = 'auto';
      drawing.style.height = 'auto';
      drawing.style.maxWidth = '100%';
      drawing.style.maxHeight = '100%';
      holder.replaceChildren(drawing);
    });
  }
}
