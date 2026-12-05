import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  type OnModuleInit,
} from '@nestjs/common';
import { type AccessRole, COLLAB_CLOSE, roleAtLeast } from '@freagram/shared';
import { SessionService } from '../auth/session.service';
import { AppConfig } from '../config/app-config';
import { DiagramAccessService } from '../diagrams/diagram-access.service';
import { LiveDiagramStore } from '../diagrams/live-diagram.store';
import {
  LiveDocuments,
  type LiveDocumentsHandler,
} from '../live/live-documents';
import type { Connection } from './connection';
import { Room, type RoomHooks } from './room';

/**
 * A room nobody is connected to stays in memory this long, so that a page
 * reload or a dropped connection does not mean loading it all again.
 */
const IDLE_ROOM_MS = 30_000;
/** WebSocket close code: "the server is going away" (clients reconnect). */
const CLOSE_GOING_AWAY = 1001;

/**
 * Keeps the diagrams that are open for live editing, and connects them to
 * the rest of the API: REST and MCP reads see what was just typed, REST and
 * MCP writes appear in front of whoever is typing, and connections end when
 * the access behind them does.
 *
 * Rooms live in this process's memory, so live collaboration assumes a
 * single API instance. (A second instance would still never overwrite
 * anything — saves are conditional — but its users would not see each
 * other's keystrokes.)
 */
@Injectable()
export class CollabService
  implements LiveDocumentsHandler, OnModuleInit, BeforeApplicationShutdown
{
  private readonly logger = new Logger(CollabService.name);
  private readonly rooms = new Map<string, Room>();
  private readonly loading = new Map<string, Promise<Room | null>>();
  private readonly idleTimers = new Map<Room, NodeJS.Timeout>();
  private readonly connectionsPerUser = new Map<string, number>();
  private connectionCount = 0;
  private checkTimer: NodeJS.Timeout | undefined;
  private stopped = false;

  private readonly hooks: RoomHooks = {
    left: (connection) => this.left(connection),
    emptied: (room) => this.unloadLater(room),
    ended: (room) => this.forget(room),
  };

  constructor(
    private readonly live: LiveDocuments,
    private readonly store: LiveDiagramStore,
    private readonly access: DiagramAccessService,
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    this.live.register(this);
    this.checkTimer = setInterval(
      () => void this.checkAll(),
      this.config.collab.accessCheckMs,
    );
    this.checkTimer.unref();
  }

  /**
   * Saves everything, then lets everyone go (they reconnect on their own).
   * Before the shutdown proper: the database is still there to save to, and
   * the HTTP server is not kept waiting by connections that never end.
   */
  async beforeApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearInterval(this.checkTimer);
    await Promise.allSettled([...this.loading.values()]);
    const rooms = [...this.rooms.values()];
    await Promise.all(rooms.map((room) => room.flush()));
    for (const room of rooms) room.end(CLOSE_GOING_AWAY, 'Server is stopping');
  }

  // --- Rooms -------------------------------------------------------------------------
  /**
   * The diagram's room, loading it if nobody has it open. Null if there is
   * no such diagram (or it is in the trash). Says nothing about who may
   * enter: that is for the caller to have settled.
   */
  open(diagramId: string): Promise<Room | null> {
    const room = this.rooms.get(diagramId);
    if (room) return Promise.resolve(room);
    if (this.stopped) return Promise.resolve(null);

    let pending = this.loading.get(diagramId);
    if (!pending) {
      pending = Room.load(diagramId, this.store, this.config.collab, this.hooks)
        .then((loaded) => {
          if (!loaded) return null;
          if (this.stopped) {
            loaded.end(CLOSE_GOING_AWAY, 'Server is stopping');
            return null;
          }
          this.rooms.set(diagramId, loaded);
          // In case whoever asked for it never enters.
          this.unloadLater(loaded);
          return loaded;
        })
        .finally(() => this.loading.delete(diagramId));
      this.loading.set(diagramId, pending);
    }
    return pending;
  }

  /** Whether one more connection for this person is within the caps. */
  hasRoomFor(userId: string): boolean {
    return (
      this.connectionCount < this.config.collab.maxConnections &&
      (this.connectionsPerUser.get(userId) ?? 0) <
        this.config.collab.maxConnectionsPerUser
    );
  }

  /** Puts an admitted connection into its room. */
  enter(room: Room, connection: Connection): void {
    this.connectionCount++;
    this.connectionsPerUser.set(
      connection.userId,
      (this.connectionsPerUser.get(connection.userId) ?? 0) + 1,
    );
    clearTimeout(this.idleTimers.get(room));
    this.idleTimers.delete(room);
    room.join(connection);
  }

  /** How many connections are open (for the health of the process). */
  get openConnections(): number {
    return this.connectionCount;
  }

  private left(connection: Connection): void {
    this.connectionCount = Math.max(0, this.connectionCount - 1);
    const remaining = (this.connectionsPerUser.get(connection.userId) ?? 1) - 1;
    if (remaining > 0) {
      this.connectionsPerUser.set(connection.userId, remaining);
    } else {
      this.connectionsPerUser.delete(connection.userId);
    }
  }

  private unloadLater(room: Room): void {
    clearTimeout(this.idleTimers.get(room));
    const timer = setTimeout(() => void this.unload(room), IDLE_ROOM_MS);
    timer.unref();
    this.idleTimers.set(room, timer);
  }

  private async unload(room: Room): Promise<void> {
    this.idleTimers.delete(room);
    if (room.ended || room.size > 0) return;
    await room.flush();
    if (room.ended || room.size > 0) return;
    if (!room.isSaved) {
      // Could not be saved just now: what was typed is only here. Keep it.
      this.unloadLater(room);
      return;
    }
    room.end(CLOSE_GOING_AWAY, 'Idle');
  }

  private forget(room: Room): void {
    clearTimeout(this.idleTimers.get(room));
    this.idleTimers.delete(room);
    if (this.rooms.get(room.diagramId) === room) {
      this.rooms.delete(room.diagramId);
    }
  }

  // --- What the rest of the API asks for (LiveDocumentsHandler) ------------------------
  async flush(diagramId: string): Promise<void> {
    await this.rooms.get(diagramId)?.flush();
  }

  async flushAll(): Promise<void> {
    await Promise.all(
      [...this.rooms.values()]
        .filter((room) => room.hasPendingSave)
        .map((room) => room.flush()),
    );
  }

  async changed(diagramId: string): Promise<void> {
    const room = this.rooms.get(diagramId) ?? (await this.loaded(diagramId));
    await room?.refresh();
  }

  closed(diagramId: string): void {
    this.rooms.get(diagramId)?.end(COLLAB_CLOSE.gone, 'Diagram is gone');
    // One that is being opened at this very moment ends as soon as it is.
    void this.loaded(diagramId).then((room) =>
      room?.end(COLLAB_CLOSE.gone, 'Diagram is gone'),
    );
  }

  commentsChanged(diagramId: string): void {
    this.rooms.get(diagramId)?.commentsChanged();
  }

  accessChanged(diagramId: string): void {
    const room = this.rooms.get(diagramId);
    if (room) void this.check(room);
  }

  userGone(userId: string): void {
    for (const room of [...this.rooms.values()]) {
      for (const connection of room.people) {
        if (connection.userId === userId) {
          room.expel(
            connection,
            COLLAB_CLOSE.unauthenticated,
            'Account was deleted',
          );
        }
      }
    }
  }

  private async loaded(diagramId: string): Promise<Room | null> {
    try {
      return (await this.loading.get(diagramId)) ?? null;
    } catch {
      return null;
    }
  }

  // --- Access, while a connection lasts ------------------------------------------------
  /**
   * Looks at every open connection again: is the session still signed in,
   * may the person still open the diagram, and in the same role? Also
   * brings each room up to date with the stored diagram, as a safety net.
   *
   * Changes to sharing are applied at once (see `accessChanged`); this
   * periodic pass is what catches a share link reaching its expiry, or
   * somebody signing out.
   */
  async checkAll(): Promise<void> {
    for (const room of [...this.rooms.values()]) {
      if (room.size === 0) continue;
      await room.refresh();
      await this.check(room);
    }
  }

  private async check(room: Room): Promise<void> {
    try {
      const people = room.people;
      if (people.length === 0) return;
      const active = await this.sessions.activeAmong([
        ...new Set(people.map((connection) => connection.sessionId)),
      ]);
      const roles = new Map<string, AccessRole | null>();
      for (const connection of people) {
        if (roles.has(connection.userId)) continue;
        roles.set(
          connection.userId,
          await this.access.roleOf(
            {
              kind: 'user',
              userId: connection.userId,
              sessionId: connection.sessionId,
            },
            { id: room.diagramId, ownerId: room.ownerId },
          ),
        );
      }
      if (room.ended) return;
      for (const connection of people) {
        const role = roles.get(connection.userId) ?? null;
        if (!active.has(connection.sessionId)) {
          room.expel(connection, COLLAB_CLOSE.unauthenticated, 'Signed out');
        } else if (!role) {
          room.expel(connection, COLLAB_CLOSE.forbidden, 'Access was removed');
        } else if (roleAtLeast(role, 'editor') !== connection.canEdit) {
          // They come straight back, and are let in with their new role.
          room.expel(
            connection,
            COLLAB_CLOSE.accessChanged,
            'Access has changed',
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Could not re-check access to diagram ${room.diagramId}: ${
          error instanceof Error ? error.name : 'unknown error'
        }`,
      );
    }
  }
}
