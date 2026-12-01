import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Check, Copy } from 'lucide';
import { Icon } from '../../core/ui/icon';
import { KEY_PLACEHOLDER, clientSetups } from '../connect/snippets';

const COPIED_FOR_MS = 2000;

/**
 * The third sheet of the homepage, printed in negative: what an agent can do
 * here, and the one command that connects one.
 */
@Component({
  selector: 'fg-home-agents',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'fg-sheet' },
  template: `
    <section
      id="agents"
      class="agents"
      aria-labelledby="agents-title"
      tabindex="-1"
    >
      <div class="text">
        <h2 id="agents-title" class="title">
          Your agent works on the same diagram
        </h2>
        <p>
          Everything a person can do here, an agent can do through the REST API
          and the MCP server: list, read, create, change, validate and render
          diagrams.
        </p>
        <ul class="facts" role="list">
          <li>What an agent changes appears in open editors at once</li>
          <li>An agent never overwrites what somebody typed a moment ago</li>
          <li>
            Each of its changes is a version, signed with the name of its key
          </li>
        </ul>
      </div>
      <figure class="terminal">
        <figcaption class="terminal__caption">
          <span>Connect Claude Code, once, in a terminal</span>
          <button type="button" class="copy" (click)="copy()">
            <fg-icon [icon]="copied() ? icons.check : icons.copy" [size]="14" />
            <span aria-live="polite">{{ copied() ? 'Copied' : 'Copy' }}</span>
          </button>
        </figcaption>
        <pre class="terminal__code"><code>{{ connectCommand }}</code></pre>
        <p class="terminal__note">
          Cursor, VS Code and other clients are set up from the app, with a key
          you create there.
        </p>
      </figure>
    </section>
    <span class="fg-sheet__mark fg-lettering" aria-hidden="true"
      >Sheet 03 / 04</span
    >
  `,
  styleUrl: './agents.section.scss',
})
export class HomeAgents {
  protected readonly icons = { copy: Copy, check: Check };
  protected readonly copied = signal(false);

  /** The one command that connects an agent, as the app itself gives it. */
  protected readonly connectCommand = clientSetups(
    `${window.location.origin}/mcp`,
    KEY_PLACEHOLDER,
  )[0].snippet;

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.connectCommand);
    } catch {
      // No clipboard here (an old browser, or no permission): the command is
      // on the page to be selected by hand.
      return;
    }
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), COPIED_FOR_MS);
  }
}
