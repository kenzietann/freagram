import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import {
  COLLAB_CLOSE,
  COLLAB_WS_PATH,
  type CollabUser,
  presenceColor,
  roleAtLeast,
} from '@freagram/shared';
import { type WebSocket, WebSocketServer } from 'ws';
import { ACCESS_COOKIE } from '../auth/cookies';
import type { UserPrincipal } from '../auth/principal';
import { SessionService } from '../auth/session.service';
import { AppConfig } from '../config/app-config';
import { DiagramAccessService } from '../diagrams/diagram-access.service';
import { UsersService } from '../users/users.service';
import { CollabService } from './collab.service';
import { Connection } from './connection';
import type { Room } from './room';

/**
 * Anti-abuse bound on one message. The largest honest ones carry a whole
 * document (1 MB of text plus its editing history) after time offline.
 */
const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;
/** A connection that does not answer a ping within this time is dead. */
const HEARTBEAT_MS = 30_000;
/** WebSocket close code: "try again later". */
const CLOSE_TRY_AGAIN = 1013;
/**
 * Anti-abuse bound on how often one person may open a connection. Opening
 * one costs a handful of database queries; a tab that keeps reconnecting on
 * a bad network does so a couple of dozen times a minute at most.
 */
const MAX_HANDSHAKES_PER_MINUTE = 120;
const MINUTE_MS = 60_000;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ROOM_PATH = new RegExp(`^${COLLAB_WS_PATH}/(${UUID})$`, 'i');

type Admission =
  | { admitted: true; room: Room; user: CollabUser; sessionId: string }
  | { admitted: false; code: number; reason: string };

function turnedAway(code: number, reason: string): Admission {
  return { admitted: false, code, reason };
}

/** Answers a handshake with a plain HTTP error and hangs up. */
function refuse(socket: Duplex, status: number, text: string): void {
  socket.end(
    `HTTP/1.1 ${status} ${text}\r\n` +
      'Connection: close\r\nContent-Length: 0\r\n\r\n',
  );
}

function cookieValue(header: string | undefined, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * The WebSocket endpoint of live collaboration:
 * `<origin>/ws/diagrams/<diagram id>`.
 *
 * A connection is let in exactly like a request to the REST API would be:
 * by the session cookie, and then by the one access check every other door
 * to a diagram goes through. Two things are particular to WebSockets:
 *
 *  - Browsers send cookies with a WebSocket handshake from any page, and do
 *    not apply CORS to it. The `Origin` header is therefore checked here:
 *    only this application's own pages may connect.
 *  - A browser cannot see why a handshake was refused. So a handshake that
 *    passes the origin check is always completed, and a caller who may not
 *    come in is told why by a close code (see `COLLAB_CLOSE`) before
 *    anything else is sent.
 */
@Injectable()
export class CollabGateway
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(CollabGateway.name);
  private readonly server = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
    perMessageDeflate: false,
  });
  private readonly allowedOrigin: string;
  private readonly pings = new Map<WebSocket, Connection>();
  /** Handshakes per person in the current minute. */
  private readonly handshakes = new Map<string, number>();
  private handshakeWindow = 0;
  private heartbeat: NodeJS.Timeout | undefined;
  private httpServer: Server | undefined;

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly collab: CollabService,
    private readonly sessions: SessionService,
    private readonly access: DiagramAccessService,
    private readonly users: UsersService,
    config: AppConfig,
  ) {
    this.allowedOrigin = new URL(config.appUrl).origin;
  }

  onApplicationBootstrap(): void {
    this.httpServer = this.adapterHost.httpAdapter.getHttpServer() as Server;
    this.httpServer.on('upgrade', this.onUpgrade);
    this.heartbeat = setInterval(() => this.ping(), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  /**
   * Before the HTTP server is closed — which waits for every connection to
   * end, and these never end by themselves.
   */
  beforeApplicationShutdown(): void {
    clearInterval(this.heartbeat);
    this.httpServer?.off('upgrade', this.onUpgrade);
    // Rooms say goodbye properly (and save); whatever is left is cut.
    for (const socket of this.server.clients) {
      if (!this.pings.has(socket)) socket.terminate();
    }
    this.server.close();
  }

  private readonly onUpgrade = (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void => {
    let url: URL;
    try {
      url = new URL(request.url ?? '', 'http://localhost');
    } catch {
      refuse(socket, 400, 'Bad Request');
      return;
    }
    const match = ROOM_PATH.exec(url.pathname);
    if (!match) {
      refuse(socket, 404, 'Not Found');
      return;
    }
    if (request.headers.origin !== this.allowedOrigin) {
      refuse(socket, 403, 'Forbidden');
      return;
    }
    // The caller may hang up while they are being looked up.
    socket.on('error', () => socket.destroy());

    void this.admit(request, match[1].toLowerCase(), url)
      .catch((error: unknown): Admission => {
        this.logger.error(
          `Could not open a live connection: ${
            error instanceof Error ? error.name : 'unknown error'
          }`,
        );
        return turnedAway(CLOSE_TRY_AGAIN, 'Try again');
      })
      .then((admission) => {
        if (socket.destroyed) return;
        this.server.handleUpgrade(request, socket, head, (webSocket) =>
          this.connected(webSocket, admission),
        );
      });
  };

  /** Who is calling, and may they be in this diagram? */
  private async admit(
    request: IncomingMessage,
    diagramId: string,
    url: URL,
  ): Promise<Admission> {
    const token = cookieValue(request.headers.cookie, ACCESS_COOKIE);
    const session = token ? await this.sessions.verifyAccessToken(token) : null;
    // A connection outlives its access token, so — unlike a single request —
    // it is only opened for a session that has not been signed out.
    if (!session || !(await this.sessions.isActive(session.sessionId))) {
      return turnedAway(COLLAB_CLOSE.unauthenticated, 'Sign in again');
    }
    if (
      !this.withinHandshakeBudget(session.userId) ||
      !this.collab.hasRoomFor(session.userId)
    ) {
      return turnedAway(COLLAB_CLOSE.overloaded, 'Too many connections');
    }

    const principal: UserPrincipal = { kind: 'user', ...session };
    let canEdit: boolean;
    try {
      const { role } = await this.access.require(
        principal,
        diagramId,
        'viewer',
      );
      canEdit = roleAtLeast(role, 'editor');
    } catch (error) {
      // No such diagram, or none this person may see: one and the same.
      if (error instanceof NotFoundException) {
        return turnedAway(COLLAB_CLOSE.gone, 'Diagram not found');
      }
      throw error;
    }

    let user: CollabUser;
    try {
      const account = await this.users.getById(session.userId);
      user = {
        id: account.id,
        name: account.name,
        avatarUrl: account.avatarUrl,
        ...presenceColor(account.id),
        canEdit,
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        return turnedAway(COLLAB_CLOSE.unauthenticated, 'Sign in again');
      }
      throw error;
    }

    const room = await this.collab.open(diagramId);
    if (!room) return turnedAway(COLLAB_CLOSE.gone, 'Diagram not found');

    // A client that has synced before says which document it holds. If the
    // server has had to rebuild it since, merging the two would duplicate
    // the text: the client must start again from a fresh copy.
    const epoch = url.searchParams.get('epoch');
    if (epoch !== null && Number(epoch) !== room.epoch) {
      return turnedAway(COLLAB_CLOSE.reset, 'Document was rebuilt');
    }
    return { admitted: true, room, user, sessionId: session.sessionId };
  }

  private connected(socket: WebSocket, admission: Admission): void {
    if (!admission.admitted) {
      socket.on('error', () => socket.terminate());
      socket.close(admission.code, admission.reason);
      return;
    }
    const { room, user, sessionId } = admission;
    if (room.ended) {
      // It ended while this caller was on the way in: have them come back.
      socket.on('error', () => socket.terminate());
      socket.close(CLOSE_TRY_AGAIN, 'Try again');
      return;
    }
    const connection = new Connection(socket, user, sessionId);
    this.pings.set(socket, connection);
    socket.on('close', () => this.pings.delete(socket));
    this.collab.enter(room, connection);
  }

  private withinHandshakeBudget(userId: string): boolean {
    const window = Math.floor(Date.now() / MINUTE_MS);
    if (window !== this.handshakeWindow) {
      this.handshakeWindow = window;
      this.handshakes.clear();
    }
    const count = (this.handshakes.get(userId) ?? 0) + 1;
    this.handshakes.set(userId, count);
    return count <= MAX_HANDSHAKES_PER_MINUTE;
  }

  /** Finds connections whose other end has silently gone. */
  private ping(): void {
    for (const [socket, connection] of this.pings) {
      if (!connection.alive) {
        socket.terminate();
        continue;
      }
      connection.alive = false;
      socket.ping();
    }
  }
}
