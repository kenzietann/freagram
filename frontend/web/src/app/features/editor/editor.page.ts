import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { DiagramDto } from '@freagram/shared';
import { ArrowLeft } from 'lucide';
import { apiErrorCode, apiErrorMessage } from '../../core/api/api-error';
import { DiagramsApi } from '../../core/api/diagrams.api';
import { Icon } from '../../core/ui/icon';
import { ToastService } from '../../core/ui/toast';

/**
 * Temporary plain-text editor so diagrams can be opened and saved end to end.
 * Milestone 4 replaces it with CodeMirror and the live canvas.
 */
@Component({
  selector: 'fg-editor-page',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="editor">
      <a class="fg-btn fg-btn--ghost back" routerLink="/">
        <fg-icon [icon]="icons.back" /> All diagrams
      </a>

      @if (diagram.isLoading()) {
        <div class="state" role="status">
          <span class="fg-spinner" aria-hidden="true"></span>
          <span class="fg-visually-hidden">Loading diagram</span>
        </div>
      } @else if (diagram.error()) {
        <div class="fg-notice fg-notice--danger" role="alert">
          This diagram does not exist, or you do not have access to it.
        </div>
      } @else if (diagram.value(); as current) {
        <h1 class="title">{{ current.title }}</h1>
        <label class="fg-field">
          <span class="fg-field__label">Mermaid source</span>
          <textarea
            class="fg-textarea code"
            spellcheck="false"
            rows="18"
            [value]="code() ?? current.code"
            [disabled]="current.deletedAt !== null"
            (input)="code.set($any($event.target).value)"
          ></textarea>
        </label>
        <div class="actions">
          <button
            type="button"
            class="fg-btn fg-btn--primary"
            [disabled]="!dirty() || saving()"
            (click)="save(current)"
          >
            Save
          </button>
          <span class="version">Version {{ current.version }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    .editor {
      display: grid;
      gap: var(--fg-space-4);
      max-width: 56rem;
      margin-inline: auto;
      padding: var(--fg-space-6);
    }

    .back {
      justify-self: start;
    }

    .title {
      font-size: var(--fg-text-2xl);
      overflow-wrap: anywhere;
    }

    .code {
      font-family: var(--fg-font-mono);
      font-size: var(--fg-text-sm);
    }

    .actions {
      display: flex;
      align-items: center;
      gap: var(--fg-space-3);
    }

    .version {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
    }

    .state {
      display: grid;
      place-items: center;
      min-height: 12rem;
      color: var(--fg-text-muted);
    }
  `,
})
export class EditorPage {
  /** From the `/d/:id` route parameter. */
  readonly id = input.required<string>();

  private readonly api = inject(DiagramsApi);
  private readonly toasts = inject(ToastService);
  protected readonly icons = { back: ArrowLeft };

  protected readonly diagram = resource({
    params: () => this.id(),
    loader: ({ params }) => this.api.get(params),
  });
  /** Unsaved text; null while it matches what was loaded. */
  protected readonly code = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly dirty = computed(() => {
    const code = this.code();
    return code !== null && code !== this.diagram.value()?.code;
  });

  protected async save(current: DiagramDto): Promise<void> {
    const code = this.code();
    if (code === null) return;
    this.saving.set(true);
    try {
      const updated = await this.api.update(current.id, {
        code,
        version: current.version,
      });
      this.diagram.set(updated);
      this.code.set(null);
      this.toasts.success('Saved');
    } catch (error) {
      this.toasts.error(
        apiErrorCode(error) === 'version_conflict'
          ? 'Someone else changed this diagram. Reload to see their version.'
          : apiErrorMessage(error, 'Could not save the diagram.'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
