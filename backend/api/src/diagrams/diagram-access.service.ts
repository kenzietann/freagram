import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  type AccessRole,
  type ShareRole,
  roleAtLeast,
  strongerRole,
} from '@freagram/shared';
import { DataSource } from 'typeorm';
import type { Principal } from '../auth/principal';
import { Diagram } from '../database/entities';
import { LiveDocuments } from '../live/live-documents';

export interface DiagramAccess {
  diagram: Diagram;
  role: AccessRole;
  /** Display name of the diagram's owner. */
  ownerName: string;
}

export function diagramNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'diagram_not_found',
    message: 'Diagram not found',
  });
}

/**
 * SQL for every grant a user holds on diagrams they do not own, as rows of
 * `(diagram_id, role)`:
 *
 *  - being invited as a collaborator;
 *  - having joined through a share link — for exactly as long as that link is
 *    neither revoked nor expired.
 *
 * `user` is the placeholder for the user id (`$1` or `:userId`). This is the
 * one definition of "shared with"; the access check and the "shared with me"
 * list both build on it.
 */
export function grantsSql(user: string): string {
  return `
    SELECT c.diagram_id, c.role
      FROM collaborators c
     WHERE c.user_id = ${user}
    UNION ALL
    SELECT l.diagram_id, l.role
      FROM share_link_members m
      JOIN share_links l ON l.id = m.share_link_id
     WHERE m.user_id = ${user}
       AND l.revoked_at IS NULL
       AND (l.expires_at IS NULL OR l.expires_at > now())`;
}

/**
 * The single place that decides who may do what with a diagram. Every code
 * path that reads or changes a diagram — REST, MCP, WebSocket — goes through
 * `require()`.
 *
 * A diagram the caller has no access to is reported as "not found", never as
 * "forbidden", so that ids cannot be probed for existence.
 */
@Injectable()
export class DiagramAccessService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly live: LiveDocuments,
  ) {}

  /**
   * Loads the diagram if the principal holds at least the `needed` role.
   *
   * @throws NotFoundException  no such diagram, or no access to it at all
   * @throws ForbiddenException access exists but is too weak (e.g. a viewer
   *                            trying to edit)
   */
  async require(
    principal: Principal,
    diagramId: string,
    needed: AccessRole,
    options: { includeTrashed?: boolean } = {},
  ): Promise<DiagramAccess> {
    // People editing live are a second or two ahead of the database. Whoever
    // comes through here is about to read or change the stored diagram, so
    // it has to be current first.
    await this.live.flush(diagramId);
    const diagram = await this.dataSource.getRepository(Diagram).findOne({
      where: { id: diagramId },
      relations: { owner: true },
      withDeleted: true,
    });
    if (!diagram) throw diagramNotFound();

    const role = await this.roleOf(principal, diagram);
    if (!role) throw diagramNotFound();

    // The trash belongs to the owner alone.
    if (diagram.deletedAt && !(options.includeTrashed && role === 'owner')) {
      throw diagramNotFound();
    }

    if (!roleAtLeast(role, needed)) {
      throw new ForbiddenException({
        code: 'insufficient_access',
        message:
          needed === 'owner'
            ? 'Only the owner of this diagram can do that'
            : 'You have view-only access to this diagram',
      });
    }
    return { diagram, role, ownerName: diagram.owner?.name ?? '' };
  }

  /**
   * The principal's role on the diagram, or null if they have none: owner,
   * or the strongest of what was shared with them.
   */
  async roleOf(
    principal: Principal,
    diagram: Pick<Diagram, 'id' | 'ownerId'>,
  ): Promise<AccessRole | null> {
    if (diagram.ownerId === principal.userId) return 'owner';
    const grants: Array<{ role: ShareRole }> = await this.dataSource.query(
      `SELECT g.role FROM (${grantsSql('$1')}) g WHERE g.diagram_id = $2`,
      [principal.userId, diagram.id],
    );
    return grants.reduce<ShareRole | null>(
      (strongest, grant) => strongerRole(strongest, grant.role),
      null,
    );
  }
}
