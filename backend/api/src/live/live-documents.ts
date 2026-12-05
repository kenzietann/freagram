import { Global, Injectable, Logger, Module } from '@nestjs/common';

/**
 * What the rest of the API needs from live collaboration. The collaboration
 * module implements it; everything else only ever talks to
 * {@link LiveDocuments}.
 */
export interface LiveDocumentsHandler {
  /**
   * Writes edits that so far only exist in memory (typed a moment ago by
   * people editing live) to the database.
   */
  flush(diagramId: string): Promise<void>;
  /** The same, for every diagram that has such edits. */
  flushAll(): Promise<void>;
  /**
   * The stored diagram was changed through the API (REST, MCP, a restored
   * version…): bring the people editing live up to date.
   */
  changed(diagramId: string): Promise<void>;
  /** The diagram was deleted or moved to the trash: everybody out. */
  closed(diagramId: string): void;
  /** Who may open the diagram has changed: check everyone who is connected. */
  accessChanged(diagramId: string): void;
  /** A comment was added, changed or resolved: tell whoever has it open. */
  commentsChanged(diagramId: string): void;
  /** The account is gone: disconnect whatever it still has open. */
  userGone(userId: string): void;
}

/**
 * The seam between "a diagram in the database" and "a diagram people are
 * editing together right now".
 *
 * While a diagram is open in live sessions, the newest text lives in memory
 * for a second or two before it is saved. Anything that reads or writes the
 * stored diagram must therefore `flush` first, and anything that changes it
 * must say so afterwards — or the two views of the diagram would drift apart.
 * Without the collaboration module (some tests), every method is a no-op.
 */
@Injectable()
export class LiveDocuments {
  private readonly logger = new Logger(LiveDocuments.name);
  private handler: LiveDocumentsHandler | null = null;

  register(handler: LiveDocumentsHandler): void {
    this.handler = handler;
  }

  /**
   * Never fails: if the newest keystrokes cannot be saved right now, the
   * caller carries on with what is stored (and the save is retried).
   */
  async flush(diagramId: string): Promise<void> {
    await this.quietly('flush', () => this.handler?.flush(diagramId));
  }

  /**
   * Saves whatever is waiting anywhere: for reads that span many diagrams
   * (lists, search). Costs next to nothing when nobody is typing.
   */
  async flushAll(): Promise<void> {
    await this.quietly('flushAll', () => this.handler?.flushAll());
  }

  /** Never fails: the change itself is already committed. */
  async changed(diagramId: string): Promise<void> {
    await this.quietly('changed', () => this.handler?.changed(diagramId));
  }

  closed(diagramId: string): void {
    void this.quietly('closed', () => this.handler?.closed(diagramId));
  }

  accessChanged(diagramId: string): void {
    void this.quietly('accessChanged', () =>
      this.handler?.accessChanged(diagramId),
    );
  }

  commentsChanged(diagramId: string): void {
    void this.quietly('commentsChanged', () =>
      this.handler?.commentsChanged(diagramId),
    );
  }

  userGone(userId: string): void {
    void this.quietly('userGone', () => this.handler?.userGone(userId));
  }

  private async quietly(
    what: string,
    action: () => Promise<void> | void | undefined,
  ): Promise<void> {
    try {
      await action();
    } catch (error) {
      // Names the failure, never the diagram's contents.
      this.logger.error(
        `Live collaboration: "${what}" failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

@Global()
@Module({ providers: [LiveDocuments], exports: [LiveDocuments] })
export class LiveDocumentsModule {}
