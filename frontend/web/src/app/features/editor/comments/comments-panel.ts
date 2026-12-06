import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import type {
  CommentAnchorDto,
  CommentAnchorType,
  CommentDto,
} from '@freagram/shared';
import {
  Check,
  MessageSquarePlus,
  MousePointerClick,
  Pencil,
  RotateCcw,
  Trash2,
  Unlink,
  X,
} from 'lucide';
import { I18n, msg } from '../../../core/i18n/i18n.service';
import { ConfirmService } from '../../../core/ui/confirm-dialog';
import { LocalDatePipe } from '../../../core/i18n/local-date.pipe';
import { Avatar } from '../../../core/ui/avatar';
import { Icon } from '../../../core/ui/icon';
import { TimeAgoPipe } from '../../../core/ui/time-ago.pipe';
import { VisualEditor } from '../visual/visual-editor';
import { type CommentDraft, CommentComposer } from './comment-composer';
import { CommentsStore, type PlacedThread } from './comments.store';

/** What a part of the drawing is called, before its text. */
const ANCHOR_KINDS: Record<CommentAnchorType, string> = {
  node: msg('Box'),
  edge: msg('Arrow'),
  group: msg('Group'),
  participant: msg('Participant'),
  message: msg('Message'),
  note: msg('Note'),
  attribute: msg('Attribute'),
};

/** Side panel: the comments on the diagram, and writing new ones. */
@Component({
  selector: 'fg-comments-panel',
  imports: [Avatar, CommentComposer, Icon, LocalDatePipe, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="header">
      <h2 class="title" id="comments-title">{{ t('Comments') }}</h2>
      <button
        type="button"
        class="fg-btn fg-btn--ghost fg-btn--icon"
        [attr.aria-label]="t('Close comments')"
        (click)="comments.close()"
      >
        <fg-icon [icon]="icons.close" />
      </button>
    </header>

    <div class="bar">
      <div
        class="fg-segmented"
        role="group"
        [attr.aria-label]="t('Which comments')"
      >
        <button
          type="button"
          class="fg-segmented__option"
          [attr.aria-pressed]="comments.filter() === 'open'"
          (click)="comments.filter.set('open')"
        >
          {{ t('Open') }} <span class="count">{{ comments.openCount() }}</span>
        </button>
        <button
          type="button"
          class="fg-segmented__option"
          [attr.aria-pressed]="comments.filter() === 'resolved'"
          (click)="comments.filter.set('resolved')"
        >
          {{ t('Resolved') }}
          <span class="count">{{ comments.resolvedCount() }}</span>
        </button>
      </div>
      @if (
        comments.canComment() &&
        comments.draft() === undefined &&
        !comments.placing()
      ) {
        <button
          type="button"
          class="fg-btn fg-btn--sm"
          (click)="comments.begin()"
        >
          <fg-icon [icon]="icons.add" [size]="14" />
          {{ t('New') }}
        </button>
      }
    </div>

    @if (comments.placing()) {
      <div class="placing" role="status">
        <fg-icon [icon]="icons.place" [size]="16" />
        <p>
          {{
            t(
              'Click a box, arrow or participant in the drawing to comment on it.'
            )
          }}
        </p>
        <div class="placing__actions">
          <button
            type="button"
            class="fg-btn fg-btn--sm"
            (click)="comments.beginOnWhole()"
          >
            {{ t('On the whole diagram') }}
          </button>
          <button
            type="button"
            class="fg-btn fg-btn--ghost fg-btn--sm"
            (click)="comments.cancel()"
          >
            {{ t('Cancel') }}
          </button>
        </div>
      </div>
    } @else if (comments.draft() !== undefined) {
      <div class="draft">
        <p class="draft__where">
          @if (comments.draft(); as anchor) {
            {{ t('On {what}', { what: draftName(anchor) }) }}
          } @else {
            {{ t('On the whole diagram') }}
          }
        </p>
        <fg-comment-composer
          [label]="t('New comment')"
          [placeholder]="t('Write a comment')"
          [submitLabel]="t('Comment')"
          [cancellable]="true"
          [autofocus]="true"
          (submitted)="create($event)"
          (cancelled)="comments.cancel()"
        />
      </div>
    }

    @switch (comments.status()) {
      @case ('loading') {
        <div class="state" role="status">
          <span class="fg-spinner" aria-hidden="true"></span>
          <span class="fg-visually-hidden">{{ t('Loading comments') }}</span>
        </div>
      }
      @case ('error') {
        <div class="state" role="alert">
          <p>{{ t('Could not load the comments.') }}</p>
          <button type="button" class="fg-btn" (click)="comments.load()">
            {{ t('Try again') }}
          </button>
        </div>
      }
      @default {
        @if (comments.shown().length === 0) {
          <div class="state">
            @if (comments.filter() === 'resolved') {
              <p>{{ t('No resolved comments.') }}</p>
            } @else if (comments.canComment()) {
              <p>
                {{
                  t(
                    'No comments yet. Select a box or arrow and choose New, or comment on the whole diagram.'
                  )
                }}
              </p>
            } @else {
              <p>{{ t('No comments yet.') }}</p>
            }
          </div>
        } @else {
          <ol class="list" role="list" aria-labelledby="comments-title">
            @for (entry of comments.shown(); track entry.thread.id) {
              <li
                #threadItem
                class="thread"
                [attr.data-thread]="entry.thread.id"
                [class.is-focused]="comments.focused() === entry.thread.id"
              >
                <button
                  type="button"
                  class="thread__where"
                  [attr.aria-label]="
                    t('Show comment {n} on the drawing', { n: entry.number })
                  "
                  (click)="comments.focus(entry.thread.id)"
                >
                  <span class="number">{{ entry.number }}</span>
                  @if (entry.thread.anchor; as anchor) {
                    <span class="thread__anchor">{{
                      placeName(entry, anchor)
                    }}</span>
                    @if (entry.orphaned) {
                      <span
                        class="orphan"
                        [title]="t('This part is no longer in the drawing.')"
                      >
                        <fg-icon [icon]="icons.orphan" [size]="12" />
                        {{ t('No longer in the drawing') }}
                      </span>
                    }
                  } @else {
                    <span class="thread__anchor">{{
                      t('The whole diagram')
                    }}</span>
                  }
                </button>

                @for (
                  comment of entry.thread.comments;
                  track comment.id;
                  let first = $first
                ) {
                  <article class="comment" [class.comment--reply]="!first">
                    <header class="comment__head">
                      <fg-avatar
                        [name]="comment.author?.name ?? t('Deleted account')"
                        [src]="comment.author?.avatarUrl ?? null"
                        [size]="22"
                      />
                      <span class="comment__who">{{
                        comment.author?.name ?? t('Deleted account')
                      }}</span>
                      <time
                        class="comment__when"
                        [attr.datetime]="comment.createdAt"
                        [title]="comment.createdAt | localDate: 'datetime'"
                        >{{ comment.createdAt | timeAgo }}</time
                      >
                      @if (comment.editedAt) {
                        <span class="comment__edited">{{ t('(edited)') }}</span>
                      }
                      <span class="comment__tools">
                        @if (mine(comment) && comments.canComment()) {
                          <button
                            type="button"
                            class="fg-btn fg-btn--ghost fg-btn--icon tool"
                            [attr.aria-label]="t('Change comment')"
                            [title]="t('Change comment')"
                            (click)="editing.set(comment.id)"
                          >
                            <fg-icon [icon]="icons.edit" [size]="13" />
                          </button>
                        }
                        @if (
                          (mine(comment) && comments.canComment()) ||
                          comments.isOwner()
                        ) {
                          <button
                            type="button"
                            class="fg-btn fg-btn--ghost fg-btn--icon tool"
                            [attr.aria-label]="
                              t(
                                first
                                  ? 'Remove the whole thread'
                                  : 'Remove comment'
                              )
                            "
                            [title]="
                              t(
                                first
                                  ? 'Remove the whole thread'
                                  : 'Remove comment'
                              )
                            "
                            (click)="remove(entry, comment, first)"
                          >
                            <fg-icon [icon]="icons.remove" [size]="13" />
                          </button>
                        }
                      </span>
                    </header>
                    @if (editing() === comment.id) {
                      <fg-comment-composer
                        [label]="t('Change comment')"
                        [initial]="comment.body"
                        [submitLabel]="t('Save')"
                        [cancellable]="true"
                        [autofocus]="true"
                        (submitted)="saveEdit(comment, $event)"
                        (cancelled)="editing.set(null)"
                      />
                    } @else {
                      <p class="comment__body">
                        @for (
                          part of mentionParts(comment.body);
                          track $index
                        ) {
                          @if (part.mention) {
                            <span class="mention">{{ part.text }}</span>
                          } @else {
                            {{ part.text }}
                          }
                        }
                      </p>
                    }
                  </article>
                }

                @if (entry.thread.resolvedAt) {
                  <p class="resolved">
                    <fg-icon [icon]="icons.resolve" [size]="12" />
                    {{
                      t('Resolved by {name}', {
                        name:
                          entry.thread.resolvedBy?.name ?? t('Deleted account'),
                      })
                    }}
                  </p>
                }

                @if (comments.canComment()) {
                  <div class="thread__actions">
                    @if (replying() === entry.thread.id) {
                      <fg-comment-composer
                        [label]="t('Reply')"
                        [placeholder]="t('Reply')"
                        [submitLabel]="t('Reply')"
                        [cancellable]="true"
                        [autofocus]="true"
                        (submitted)="reply(entry, $event)"
                        (cancelled)="replying.set(null)"
                      />
                    } @else {
                      <button
                        type="button"
                        class="fg-btn fg-btn--ghost fg-btn--sm"
                        (click)="replying.set(entry.thread.id)"
                      >
                        {{ t('Reply') }}
                      </button>
                      @if (entry.thread.resolvedAt) {
                        <button
                          type="button"
                          class="fg-btn fg-btn--ghost fg-btn--sm"
                          (click)="comments.resolve(entry.thread.id, false)"
                        >
                          <fg-icon [icon]="icons.reopen" [size]="14" />
                          {{ t('Open again') }}
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="fg-btn fg-btn--ghost fg-btn--sm"
                          (click)="comments.resolve(entry.thread.id, true)"
                        >
                          <fg-icon [icon]="icons.resolve" [size]="14" />
                          {{ t('Resolve') }}
                        </button>
                      }
                    }
                  </div>
                }
              </li>
            }
          </ol>
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      height: 100%;
      border-left: var(--fg-rule-width) solid var(--fg-rule);
      background: var(--fg-surface);
      animation: fg-sheet-in var(--fg-duration-enter) var(--fg-ease) both;
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex: none;
      min-height: 2.25rem;
      padding: 0 var(--fg-space-1) 0 var(--fg-space-3);
      border-bottom: 1px solid var(--fg-border-strong);
    }

    .title {
      color: var(--fg-primary);
      font-family: var(--fg-font-mono);
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--fg-space-2);
      flex: none;
      padding: var(--fg-space-2);
      border-bottom: 1px solid var(--fg-border);
    }

    .count {
      color: var(--fg-text-muted);
      font-variant-numeric: tabular-nums;
    }

    [aria-pressed='true'] .count {
      color: inherit;
    }

    .placing,
    .draft {
      display: grid;
      gap: var(--fg-space-2);
      flex: none;
      padding: var(--fg-space-3);
      border-bottom: 1px solid var(--fg-border);
      background: var(--fg-highlight-soft);
      font-size: var(--fg-text-sm);
    }

    .placing {
      grid-template-columns: auto 1fr;
      align-items: start;

      p {
        margin: 0;
      }
    }

    .placing__actions {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      gap: var(--fg-space-2);
    }

    .draft__where {
      margin: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .list {
      flex: 1;
      min-height: 0;
      margin: 0;
      padding: var(--fg-space-2);
      overflow-y: auto;
      list-style: none;
    }

    .thread {
      display: grid;
      gap: var(--fg-space-2);
      padding: var(--fg-space-2) var(--fg-space-2) var(--fg-space-3);
      border: 1px solid transparent;
      border-bottom-color: var(--fg-border);

      &.is-focused {
        border-color: var(--fg-rule);
        background: var(--fg-highlight-soft);
      }
    }

    .thread__where {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--fg-space-2);
      padding: 0;
      border: 0;
      background: none;
      color: var(--fg-text);
      font-size: var(--fg-text-xs);
      text-align: left;
      cursor: pointer;

      &:hover .thread__anchor {
        text-decoration: underline;
      }
    }

    .number {
      display: inline-grid;
      place-items: center;
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      border-radius: 10px 10px 10px 2px;
      background: var(--fg-highlight);
      color: #1a1400;
      font-family: var(--fg-font-mono);
      font-size: 11px;
      font-weight: 700;
    }

    .thread__anchor {
      color: var(--fg-text-muted);
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .orphan {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--fg-warning);
    }

    .comment {
      display: grid;
      gap: var(--fg-space-1);
    }

    .comment--reply {
      padding-left: var(--fg-space-3);
      border-left: 2px solid var(--fg-border);
    }

    .comment__head {
      display: flex;
      align-items: center;
      gap: var(--fg-space-2);
      min-width: 0;
      font-size: var(--fg-text-xs);
    }

    .comment__who {
      overflow: hidden;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .comment__when,
    .comment__edited {
      flex: none;
      color: var(--fg-text-muted);
    }

    .comment__tools {
      display: flex;
      margin-left: auto;
      opacity: 0;
      transition: opacity var(--fg-duration-fast) var(--fg-ease);
    }

    .comment:hover .comment__tools,
    .comment:focus-within .comment__tools {
      opacity: 1;
    }

    @media (hover: none) {
      .comment__tools {
        opacity: 1;
      }
    }

    .tool {
      width: 1.5rem;
      height: 1.5rem;
      min-height: 0;
    }

    .comment__body {
      margin: 0;
      font-size: var(--fg-text-sm);
      line-height: 1.45;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .mention {
      color: var(--fg-primary);
      font-weight: 600;
    }

    .resolved {
      display: flex;
      align-items: center;
      gap: 4px;
      margin: 0;
      color: var(--fg-text-muted);
      font-size: var(--fg-text-xs);
    }

    .thread__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--fg-space-1);

      fg-comment-composer {
        flex: 1;
      }
    }

    .state {
      display: grid;
      justify-items: center;
      align-content: center;
      flex: 1;
      gap: var(--fg-space-3);
      padding: var(--fg-space-6);
      color: var(--fg-text-muted);
      text-align: center;
      font-size: var(--fg-text-sm);
    }
  `,
})
export class CommentsPanel {
  protected readonly t = inject(I18n).t;
  protected readonly comments = inject(CommentsStore);
  private readonly visual = inject(VisualEditor);
  private readonly confirm = inject(ConfirmService);
  protected readonly icons = {
    close: X,
    add: MessageSquarePlus,
    place: MousePointerClick,
    edit: Pencil,
    remove: Trash2,
    resolve: Check,
    reopen: RotateCcw,
    orphan: Unlink,
  };

  protected readonly editing = signal<string | null>(null);
  protected readonly replying = signal<string | null>(null);
  private readonly items = viewChildren<ElementRef<HTMLElement>>('threadItem');

  constructor() {
    // The thread pointed out on the canvas comes into view in the list.
    effect(() => {
      const id = this.comments.focused();
      const items = this.items();
      untracked(() => {
        if (!id) return;
        items
          .find((item) => item.nativeElement.dataset['thread'] === id)
          ?.nativeElement.scrollIntoView?.({ block: 'nearest' });
      });
    });
  }

  protected mine(comment: CommentDto): boolean {
    return (
      comment.author !== null && comment.author.userId === this.comments.me()
    );
  }

  /** "Box “Review”": what kind of part, and what it says. */
  protected anchorName(anchor: CommentAnchorDto): string {
    const kind = this.t(ANCHOR_KINDS[anchor.type]);
    return anchor.label ? `${kind} “${anchor.label}”` : kind;
  }

  /** The part a new comment is about, called as its thread will call it. */
  protected draftName(anchor: CommentAnchorDto): string {
    const element = this.comments.draftElement();
    return element ? this.visual.nameOf(element) : this.anchorName(anchor);
  }

  /** The part as it is called now; the name it had, if it is gone. */
  protected placeName(entry: PlacedThread, anchor: CommentAnchorDto): string {
    const element = entry.place?.element;
    return element ? this.visual.nameOf(element) : this.anchorName(anchor);
  }

  /** The words of a comment, with the names of people it mentions marked. */
  protected mentionParts(
    body: string,
  ): Array<{ text: string; mention: boolean }> {
    const names = this.comments
      .people()
      .map((person) => person.name)
      .filter((name) => name !== '')
      .sort((a, b) => b.length - a.length);
    if (names.length === 0) return [{ text: body, mention: false }];
    const escaped = names.map((name) =>
      name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    );
    const pattern = new RegExp(`@(?:${escaped.join('|')})`, 'gu');
    const parts: Array<{ text: string; mention: boolean }> = [];
    let last = 0;
    for (const match of body.matchAll(pattern)) {
      const at = match.index ?? 0;
      if (at > last) parts.push({ text: body.slice(last, at), mention: false });
      parts.push({ text: match[0], mention: true });
      last = at + match[0].length;
    }
    if (last < body.length)
      parts.push({ text: body.slice(last), mention: false });
    return parts;
  }

  protected async create(draft: CommentDraft): Promise<void> {
    await this.comments.create(draft.body, draft.mentions);
  }

  protected async reply(
    entry: PlacedThread,
    draft: CommentDraft,
  ): Promise<void> {
    if (
      await this.comments.reply(entry.thread.id, draft.body, draft.mentions)
    ) {
      this.replying.set(null);
    }
  }

  protected async saveEdit(
    comment: CommentDto,
    draft: CommentDraft,
  ): Promise<void> {
    if (await this.comments.edit(comment.id, draft.body))
      this.editing.set(null);
  }

  protected async remove(
    entry: PlacedThread,
    comment: CommentDto,
    first: boolean,
  ): Promise<void> {
    const confirmed = await this.confirm.confirm({
      title: first ? msg('Remove this thread?') : msg('Remove this comment?'),
      message: first
        ? msg('The comment and all its replies are removed for everyone.')
        : msg('The comment is removed for everyone.'),
      confirmLabel: msg('Remove'),
      danger: true,
    });
    if (!confirmed) return;
    await this.comments.remove(entry.thread.id, comment.id);
  }
}
