import type { CollabUser } from '@freagram/shared';
import { WebSocket } from 'ws';

/** A client this far behind is not reading: let it go rather than buffer on. */
const MAX_BUFFERED_BYTES = 16 * 1024 * 1024;

// Anti-abuse budgets, far above what typing, selecting and pasting produce:
// a burst allowance that refills at a steady rate.
const BURST_MESSAGES = 1500;
const MESSAGES_PER_SECOND = 250;
const BURST_BYTES = 12 * 1024 * 1024;
const BYTES_PER_SECOND = 2 * 1024 * 1024;

/** One browser tab, connected to one diagram. */
export class Connection {
  /**
   * The awareness client id this connection speaks for: its own tab's.
   * Null until it has introduced itself.
   */
  presenceId: number | null = null;
  /** Cleared by every ping and set again by its pong. */
  alive = true;

  private messageBudget = BURST_MESSAGES;
  private byteBudget = BURST_BYTES;
  private refilledAt = Date.now();

  constructor(
    readonly socket: WebSocket,
    /** Who this is, as established by the server — never by the client. */
    readonly user: CollabUser,
    readonly sessionId: string,
  ) {}

  get userId(): string {
    return this.user.id;
  }

  get canEdit(): boolean {
    return this.user.canEdit;
  }

  send(message: Uint8Array): void {
    if (this.socket.readyState !== WebSocket.OPEN) return;
    if (this.socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.socket.terminate();
      return;
    }
    this.socket.send(message, { binary: true }, (error) => {
      if (error) this.socket.terminate();
    });
  }

  close(code: number, reason: string): void {
    if (
      this.socket.readyState === WebSocket.OPEN ||
      this.socket.readyState === WebSocket.CONNECTING
    ) {
      this.socket.close(code, reason);
    }
  }

  /** Accounts for an incoming message. False once the budget is spent. */
  spend(bytes: number): boolean {
    const now = Date.now();
    const elapsedSeconds = (now - this.refilledAt) / 1000;
    this.refilledAt = now;
    this.messageBudget = Math.min(
      BURST_MESSAGES,
      this.messageBudget + elapsedSeconds * MESSAGES_PER_SECOND,
    );
    this.byteBudget = Math.min(
      BURST_BYTES,
      this.byteBudget + elapsedSeconds * BYTES_PER_SECOND,
    );
    this.messageBudget -= 1;
    this.byteBudget -= bytes;
    return this.messageBudget >= 0 && this.byteBudget >= 0;
  }
}
