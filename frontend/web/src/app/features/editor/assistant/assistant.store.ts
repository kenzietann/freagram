import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { type DiagramError, sameLines } from '@freagram/shared';
import { AiSettings } from '../../../core/ai/ai-settings';
import {
  AssistantError,
  type AssistantFailure,
  type AssistantReply,
  type AssistantUsage,
  DiagramAssistant,
  FIX_PROMPT,
} from '../../../core/ai/assistant';
import {
  MermaidRenderer,
  type RenderedDiagram,
} from '../../../core/mermaid/mermaid-renderer';
import { EditorStore } from '../editor.store';
import { I18n } from '../../../core/i18n/i18n.service';

/** A change the assistant suggests, waiting to be accepted or rejected. */
export interface Proposal {
  /** The whole source it would become. */
  code: string;
  /** The source the assistant was shown: what it worked from. */
  base: string;
  /** What the assistant says it did. May be empty. */
  note: string;
  /** The proposal drawn — or, if Mermaid cannot draw it, why not. */
  rendered: RenderedDiagram | null;
  error: DiagramError | null;
  /** The model that wrote it, and what it took. */
  model: string;
  usage: AssistantUsage;
}

/** Where a request to the assistant stands. */
export type AssistantPhase =
  | { name: 'idle' }
  | {
      name: 'working';
      /** asking: no answer yet · writing: it is coming in · checking: is it
       * valid Mermaid? · fixing: it was not; the assistant is told so. */
      step: 'asking' | 'writing' | 'checking' | 'fixing';
      /** Characters of the answer so far. */
      written: number;
    }
  /** It answered in words, not with a diagram. */
  | { name: 'said'; text: string }
  | { name: 'failed'; kind: AssistantFailure; message: string };

/**
 * More source than the assistant can write back in one answer. (It always
 * returns the whole diagram; see `SYSTEM_PROMPT`.)
 */
export const MAX_ASSISTANT_CODE = 50_000;

/** What Mermaid reported, as much of it as helps to fix it. */
function report(error: DiagramError): { message: string; line: number | null } {
  const detail = error.detail?.trim();
  const message =
    detail && detail !== error.message
      ? `${error.message}\n${detail.slice(0, 1500)}`
      : error.message;
  return { message, line: error.line };
}

/** Line endings like those of the text it is to replace. */
function withNewlinesOf(code: string, original: string): string {
  return original.includes('\r\n') ? code.replace(/\r?\n/g, '\r\n') : code;
}

/**
 * The diagram assistant in the editor: takes a request, asks Claude with the
 * person's own key, checks that what comes back is a diagram Mermaid can
 * draw, and holds it as a proposal until the person has looked at it.
 *
 * Nothing is changed in the diagram before `accept()`.
 */
@Injectable()
export class AssistantStore {
  private readonly editor = inject(EditorStore);
  private readonly settings = inject(AiSettings);
  private readonly t = inject(I18n).t;
  private readonly assistant = inject(DiagramAssistant);
  private readonly renderer = inject(MermaidRenderer);

  readonly phase = signal<AssistantPhase>({ name: 'idle' });
  readonly proposal = signal<Proposal | null>(null);
  /** Counts the proposals that were accepted (for whoever wants to know). */
  readonly accepted = signal(0);
  readonly working = computed(() => this.phase().name === 'working');
  /** Offered to those who may change the diagram, and only to them. */
  readonly available = computed(() => this.editor.editable());

  private running: AbortController | null = null;

  constructor() {
    // An answer belongs to the diagram it was asked about. When the page
    // turns to another diagram, what was under way for the last one stops,
    // and a proposal for it is put away: it must never be offered (let
    // alone applied) to a diagram it was not written for.
    const diagramId = computed(() => this.editor.diagram()?.id ?? null);
    let shown = untracked(diagramId);
    effect(() => {
      const id = diagramId();
      if (id === shown) return;
      shown = id;
      untracked(() => this.reset());
    });
    // Nobody is left to read an answer once the editor is closed: the
    // request stops, rather than run on at the person's expense.
    inject(DestroyRef).onDestroy(() => this.reset());
  }

  /** Asks for a diagram, or for a change to the one there is. */
  ask(prompt: string): Promise<void> {
    return this.run(prompt.trim());
  }

  /** Asks for the error in the diagram to be fixed, and nothing else. */
  fix(): Promise<void> {
    return this.run(FIX_PROMPT);
  }

  /** Stops waiting for an answer. */
  stop(): void {
    this.running?.abort();
    this.running = null;
    if (this.working()) this.phase.set({ name: 'idle' });
  }

  /** Puts away what the assistant said, or what went wrong. */
  dismiss(): void {
    if (!this.working()) this.phase.set({ name: 'idle' });
  }

  /** Makes the proposal the diagram. One step to undo, like any edit. */
  accept(): void {
    const proposal = this.proposal();
    if (!proposal || !this.editor.editable()) return;
    this.proposal.set(null);
    this.editor.edit(proposal.code);
    void this.editor.renderNow();
    this.accepted.update((count) => count + 1);
  }

  reject(): void {
    this.proposal.set(null);
  }

  /** Drops everything: the request under way, its outcome, a proposal. */
  private reset(): void {
    this.running?.abort();
    this.running = null;
    this.proposal.set(null);
    this.phase.set({ name: 'idle' });
  }

  private async run(prompt: string): Promise<void> {
    if (prompt === '' || this.working() || !this.available()) return;
    const key = this.settings.key();
    if (!key) {
      this.fail(
        'no-key',
        this.t(
          'Add your {provider} API key in Settings to use the assistant.',
          {
            provider: this.settings.providerInfo().name,
          },
        ),
      );
      return;
    }
    const diagram = this.editor.diagram();
    if (!diagram) return;
    const code = this.editor.code();
    if (code.length > MAX_ASSISTANT_CODE) {
      this.fail(
        'too-large',
        this.t(
          'This diagram is too large for the assistant: it writes the whole diagram out again, and this one would not fit in an answer.',
        ),
      );
      return;
    }

    const model = this.settings.model();
    const style = { theme: diagram.theme, layout: diagram.layout };
    const control = new AbortController();
    this.running = control;
    this.proposal.set(null);
    this.phase.set({ name: 'working', step: 'asking', written: 0 });
    const options = {
      provider: this.settings.provider(),
      key,
      signal: control.signal,
      onProgress: (written: number) => {
        if (this.running !== control) return;
        const phase = this.phase();
        const step =
          phase.name === 'working' && phase.step === 'fixing'
            ? 'fixing'
            : 'writing';
        this.phase.set({ name: 'working', step, written });
      },
    };

    try {
      const broken = this.editor.renderError();
      let reply = await this.assistant.ask(
        { prompt, code, error: broken && report(broken), model },
        options,
      );
      if (this.running !== control) return;
      let usage = reply.usage;
      if (reply.kind === 'message') {
        this.phase.set({ name: 'said', text: reply.text });
        return;
      }

      // Is it a diagram Mermaid can draw? If not, the assistant gets one
      // chance to put that right before anybody has to look at it.
      this.phase.set({ name: 'working', step: 'checking', written: 0 });
      let drawn = await this.renderer.render(reply.code, style);
      if (this.running !== control) return;
      if (!drawn.ok) {
        this.phase.set({ name: 'working', step: 'fixing', written: 0 });
        let again: AssistantReply | null = null;
        try {
          again = await this.assistant.ask(
            {
              prompt: FIX_PROMPT,
              code: reply.code,
              error: report(drawn.error),
              model,
            },
            options,
          );
        } catch (error) {
          // The second try came to nothing (a limit, the network). The
          // first answer was paid for all the same: it is shown as it is,
          // with its error, rather than thrown away.
          if (this.running !== control) return;
          if (error instanceof AssistantError && error.kind === 'stopped') {
            throw error;
          }
        }
        if (this.running !== control) return;
        if (again) {
          usage = {
            inputTokens: usage.inputTokens + again.usage.inputTokens,
            outputTokens: usage.outputTokens + again.usage.outputTokens,
          };
        }
        if (again?.kind === 'diagram') {
          reply = { ...again, note: reply.note || again.note };
          this.phase.set({ name: 'working', step: 'checking', written: 0 });
          drawn = await this.renderer.render(reply.code, style);
          if (this.running !== control) return;
        }
      }

      // Asked by somebody who could edit, answered to somebody who cannot
      // any more (their role changed, a past version is on show): there is
      // nothing a proposal could be accepted into.
      if (!this.available()) {
        this.fail(
          'other',
          'This diagram can no longer be edited here, so the answer was put aside.',
        );
        return;
      }

      const proposed = withNewlinesOf(reply.code, code);
      if (sameLines(proposed, this.editor.code())) {
        this.phase.set({
          name: 'said',
          text: reply.note
            ? `${reply.note} (That leaves the diagram as it is.)`
            : 'The assistant left the diagram as it is.',
        });
        return;
      }
      this.proposal.set({
        code: proposed,
        base: code,
        note: reply.note,
        rendered: drawn.ok ? drawn : null,
        error: drawn.ok ? null : drawn.error,
        model,
        usage,
      });
      this.phase.set({ name: 'idle' });
    } catch (error) {
      // (Stopped by the person: `stop()` has dealt with it.)
      if (this.running !== control) return;
      if (error instanceof AssistantError) {
        if (error.kind === 'stopped') this.phase.set({ name: 'idle' });
        else this.fail(error.kind, this.t(error.message, error.params));
      } else {
        this.fail(
          'other',
          this.t('The assistant failed unexpectedly. Try again.'),
        );
      }
    } finally {
      if (this.running === control) this.running = null;
    }
  }

  private fail(kind: AssistantFailure, message: string): void {
    this.phase.set({ name: 'failed', kind, message });
  }
}
